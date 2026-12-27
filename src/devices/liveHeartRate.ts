// ชีพจรสดจากช่องมาตรฐานของสายรัด แสดงเฉพาะค่าที่เพิ่งได้รับจริง และบันทึกนาทีละหนึ่งค่า
import { notifyChanged } from '../db/changes';
import { database } from '../db/open';
import { ingest } from '../engine/ingest';
import type { Draft } from '../engine/record';
import { minuteOfDay, phoneTimezone, toUtc } from '../engine/time';
import { recordEvidence } from './capabilities';
import type { InspectDriver } from './deviceScanner';
import { readHeartRate } from './heartRate';

export const START_SECONDS = 10;
/** เครื่องส่วนใหญ่ส่งทุกวินาที เงียบนานกว่านี้ถือว่าค่าเดิมเก่าเกินไป */
export const STALE_MS = 10_000;
/** ช่วงที่แสดงบนกราฟสด */
export const SHOWN_MS = 5 * 60_000;
const MINUTE = 60_000;

export interface LiveHeart {
  /** none คือยังไม่ได้เชื่อมต่อหรือชุดนี้ไม่มีคำสั่งรับค่าสด unavailable คือสายรัดไม่มีช่องชีพจรมาตรฐาน */
  status: 'none' | 'unavailable' | 'ready' | 'starting' | 'on' | 'failed';
  /** null คือตอนนี้ไม่มีค่าที่เชื่อถือได้ เหตุผลอยู่ใน waiting */
  bpm: number | null;
  waiting: 'signal' | 'skin' | null;
  points: readonly { at: number; value: number }[];
  /** จำนวนค่าที่บันทึกลงประวัติตั้งแต่กดเริ่ม null คือไม่บันทึก เพราะไม่มีหลักฐานว่าเป็นตระกูลเดียวกับ LOOP */
  saved: number | null;
}

export const NO_HEART: LiveHeart = { status: 'none', bpm: null, waiting: null, points: [], saved: null };

interface Source {
  /** null คือไม่ได้จำเครื่องนี้ จึงไม่บันทึกค่า */
  deviceId: string | null;
  firmware: string | null;
}

const toBytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

export class LiveHeartRate {
  private state: LiveHeart = NO_HEART;
  private source: Source = { deviceId: null, firmware: null };
  /** ผู้ใช้กดเริ่มแล้วยังไม่ได้กดหยุด สายรัดหลุดแล้วต่อใหม่ได้จะวัดต่อเอง */
  private wanted = false;
  private lastMinute: number | null = null;
  private noted = false;
  private stale: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly driver: InspectDriver, private readonly publish: (heart: LiveHeart) => void) {}

  /** เชื่อมและอ่านรายการช่องเสร็จแล้ว */
  opened(available: boolean, source: Source): void {
    if (source.deviceId !== this.source.deviceId) {
      this.wanted = false;
      this.noted = false;
    }
    this.source = source;
    if (!this.driver.startHeartRate) return;
    if (this.wanted && available) void this.start();
    else this.set({ ...NO_HEART, status: available ? 'ready' : 'unavailable' });
  }

  /** การเชื่อมต่อปิดหรือหลุด byUser คือผู้ใช้สั่งเอง จึงไม่วัดต่อเมื่อเชื่อมใหม่ */
  closed(byUser: boolean): void {
    if (byUser) this.wanted = false;
    this.quiet();
    if (this.state.status !== 'none') this.set(this.wanted ? { ...this.state, status: 'starting', bpm: null, waiting: 'signal' } : NO_HEART);
  }

  async start(): Promise<void> {
    if (!this.driver.startHeartRate) return;
    // ต่อใหม่หลังหลุด กราฟและจำนวนที่บันทึกยังนับต่อจากเดิม
    const again = this.wanted;
    this.wanted = true;
    if (!again) this.lastMinute = null;
    this.set({
      status: 'starting', bpm: null, waiting: 'signal', points: again ? this.state.points : [],
      saved: this.source.deviceId === null ? null : again ? (this.state.saved ?? 0) : 0,
    });
    try {
      await this.driver.startHeartRate(START_SECONDS);
      if (!this.wanted) return;
      // ค่าแรกอาจมาถึงก่อนคำสั่งนี้ตอบกลับ
      this.set({ status: 'on' });
      if (this.state.bpm === null) this.expectMore();
    } catch {
      if (!this.wanted) return;
      this.wanted = false;
      this.quiet();
      this.set({ status: 'failed', bpm: null, waiting: null });
    }
  }

  async stop(): Promise<void> {
    this.wanted = false;
    this.quiet();
    this.set({ ...NO_HEART, status: 'ready' });
    await this.driver.stopHeartRate?.();
  }

  receive(base64: string): void {
    if (!this.wanted) return;
    const reading = readHeartRate(toBytes(base64));
    if (!reading) return;
    this.expectMore();
    if (reading.bpm === null || reading.onSkin === false) return this.set({ status: 'on', bpm: null, waiting: reading.onSkin === false ? 'skin' : 'signal' });
    const at = Date.now();
    const points = [...this.state.points.filter((p) => p.at > at - SHOWN_MS), { at, value: reading.bpm }];
    this.set({ status: 'on', bpm: reading.bpm, waiting: null, points });
    void this.save(at, reading.bpm, reading.onSkin).catch(() => undefined);
  }

  /** เก็บค่าที่วัดได้จริงค่าแรกของแต่ละนาที ไม่เฉลี่ยและไม่เติมนาทีที่ขาด */
  private async save(at: number, bpm: number, onSkin: boolean | null): Promise<void> {
    const { deviceId, firmware } = this.source;
    const minute = Math.floor(at / MINUTE);
    if (!deviceId || minute === this.lastMinute) return;
    this.lastMinute = minute;
    const draft: Draft<'heart_rate'> = {
      dataType: 'heart_rate', value: bpm, unit: 'bpm', at: { utc: toUtc(at) }, origin: 'device', sourcePlatform: 'majdomo_loop', connectionMethod: 'ble_gatt',
      deviceId, dataQuality: onSkin ? 'good' : 'unknown', dedupe: { kind: 'slot', slot: minuteOfDay(at, phoneTimezone()) }, details: { context: 'unknown' },
    };
    const { inserted } = await ingest([draft]);
    if (inserted && this.wanted) this.set({ saved: (this.state.saved ?? 0) + inserted });
    if (this.noted) return;
    this.noted = true;
    // ค่าสดมาจริงแล้ว แต่ยังไม่ได้เทียบกับ G Band และไม่มีค่าย้อนหลัง จึงยังไม่ใช่ CONFIRMED
    await recordEvidence(await database(), deviceId, {
      type: 'heart_rate', status: 'PARTIALLY_SUPPORTED', firmwareVersion: firmware ?? 'unknown', evidence: 'received live values from Bluetooth SIG 180D/2A37',
    });
    notifyChanged(['devices']);
  }

  private expectMore(): void {
    this.quiet();
    this.stale = setTimeout(() => this.set({ bpm: null, waiting: 'signal' }), STALE_MS);
  }
  private quiet(): void {
    if (this.stale) clearTimeout(this.stale);
    this.stale = null;
  }
  private set(change: Partial<LiveHeart>): void {
    this.state = { ...this.state, ...change };
    this.publish(this.state);
  }
}
