// ประวัติความยินยอมและคำขอลบหรือส่งออก เพิ่มได้อย่างเดียว ฐานข้อมูลปฏิเสธการแก้และลบย้อนหลัง
import { newId } from '../engine/ids';
import type { DataType } from '../engine/record';
import { toUtc, type IsoUtc } from '../engine/time';
import type { Db } from './open';
import { ownerId } from './profile';

export const PURPOSES = [
  'process_health_data', 'cloud_sync', 'cross_border_transfer', 'vendor_sdk_server', 'ai_analysis', 'notifications',
] as const;
export type Purpose = (typeof PURPOSES)[number];

export interface ConsentEntry {
  id: string;
  purpose: Purpose;
  granted: boolean;
  policyVersion: string;
  recordedAt: IsoUtc;
}

export async function addConsent(db: Db, purpose: Purpose, granted: boolean, policyVersion: string): Promise<void> {
  await db.run(
    'INSERT INTO consents (id, user_id, purpose, policy_version, granted, recorded_at) VALUES (?, ?, ?, ?, ?, ?)',
    [newId(), await ownerId(db), purpose, policyVersion, granted ? 1 : 0, toUtc(Date.now())],
  );
}

const toEntry = (r: { id: string; purpose: Purpose; granted: number; policy_version: string; recorded_at: string }): ConsentEntry => ({
  id: r.id, purpose: r.purpose, granted: r.granted === 1, policyVersion: r.policy_version, recordedAt: r.recorded_at,
});

export async function consentHistory(db: Db): Promise<ConsentEntry[]> {
  // รหัสเรียงตามเวลา จึงใช้ตัดสินลำดับเมื่อบันทึกในมิลลิวินาทีเดียวกัน
  return (await db.all<Parameters<typeof toEntry>[0]>('SELECT * FROM consents ORDER BY recorded_at DESC, rowid DESC')).map(toEntry);
}

export async function latestConsent(db: Db, purpose: Purpose): Promise<ConsentEntry | null> {
  const row = await db.get<Parameters<typeof toEntry>[0]>(
    'SELECT * FROM consents WHERE purpose = ? ORDER BY recorded_at DESC, rowid DESC LIMIT 1',
    [purpose],
  );
  return row && toEntry(row);
}

/** ช่วงที่ผู้ใช้สั่งลบ ไม่มีค่าสุขภาพในคำขอ */
export interface ErasedRange {
  types: DataType[];
  from: IsoUtc | null;
  to: IsoUtc | null;
}

export async function addDataRequest(db: Db, kind: 'export' | 'delete_all' | 'delete_type', detail: Partial<ErasedRange> = {}): Promise<void> {
  const now = toUtc(Date.now());
  await db.run(
    "INSERT INTO data_requests (id, user_id, kind, detail, status, requested_at, finished_at) VALUES (?, ?, ?, ?, 'done', ?, ?)",
    [newId(), await ownerId(db), kind, JSON.stringify(detail), now, now],
  );
}

/** ใช้กันไม่ให้การอ่านย้อนหลังนำข้อมูลที่ผู้ใช้สั่งลบกลับมา */
export async function erasedRanges(db: Db): Promise<(ErasedRange & { requestedAt: IsoUtc })[]> {
  return (await knownRequests(db)).map((r) => ({ ...r.detail, requestedAt: r.requestedAt }));
}

/** คำสั่งลบที่ต้องไปถึงทุกเครื่องของผู้ใช้ */
export interface StoredRequest {
  id: string;
  detail: ErasedRange;
  requestedAt: IsoUtc;
}

export async function knownRequests(db: Db): Promise<StoredRequest[]> {
  const rows = await db.all<{ id: string; detail: string; requested_at: string }>(
    "SELECT id, detail, requested_at FROM data_requests WHERE kind = 'delete_type'",
  );
  return rows.map((r) => ({ id: r.id, detail: { types: [], from: null, to: null, ...JSON.parse(r.detail) }, requestedAt: r.requested_at }));
}

export async function saveRequest(db: Db, { id, detail, requestedAt }: StoredRequest): Promise<void> {
  await db.run(
    `INSERT INTO data_requests (id, user_id, kind, detail, status, requested_at, finished_at) VALUES (?, ?, 'delete_type', ?, 'done', ?, ?)
     ON CONFLICT (id) DO NOTHING`,
    [id, await ownerId(db), JSON.stringify(detail), requestedAt, toUtc(Date.now())],
  );
}
