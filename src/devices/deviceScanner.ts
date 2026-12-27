// ค้นหาเครื่องรอบตัว รวมรายการซ้ำ และให้เครื่องที่น่าจะเป็น LOOP อยู่บนสุด
import type { Advertisement, HeartRateCommands, InspectCommands, MajdomoLoopBleEvents } from '../../modules/majdomo-loop-ble';

/** ที่มาอยู่ใน DEVICE_INTEGRATION หัวข้อ 2 */
export const VEEPOO_COMPANY_ID = 0xf8f8;
export const SCAN_SECONDS = 15;

/** โมดูล native หรืออุปกรณ์จำลองที่ตอบคำสั่งชุดเดียวกัน */
export interface InspectDriver extends InspectCommands, Partial<HeartRateCommands> {
  /** มีเฉพาะในเบราว์เซอร์: ผู้ใช้เลือกเครื่องในหน้าต่างของเบราว์เซอร์แล้ว จึงเชื่อมต่อได้เลย */
  readonly choosesInSystem?: boolean;
  /** มีเฉพาะในเบราว์เซอร์ ซึ่งต้องรู้ก่อนเปิดหน้าต่างว่าจะแสดงทุกเครื่องหรือไม่ และกำลังหาเครื่องเดิมชื่ออะไร */
  showEverything?(on: boolean, knownName: string | null): void;
  /** มีเฉพาะในเบราว์เซอร์: ยังต่อเครื่องนี้ได้โดยไม่ต้องให้ผู้ใช้เลือกใหม่หรือไม่ */
  remembers?(id: string): Promise<boolean>;
  addListener<K extends keyof MajdomoLoopBleEvents>(event: K, listener: MajdomoLoopBleEvents[K]): { remove(): void };
}

export interface FoundDevice {
  /** ใช้เรียกเครื่องภายในแอปเท่านั้น บน Android คือ MAC จึงห้ามแสดงและห้ามลง log */
  id: string;
  name: string | null;
  /** null คือเบราว์เซอร์ไม่บอก */
  rssi: number | null;
  /** ประกาศรหัสผู้ผลิตเดียวกับตระกูล Veepoo ยังไม่ใช่คำยืนยันว่าเป็น LOOP และ null คือไม่รู้ */
  veepooSignal: boolean | null;
  /** แอปอื่นบนมือถือเครื่องนี้ต่ออยู่ มีเฉพาะ iOS */
  connectedElsewhere: boolean;
}

export type SignalStrength = 'strong' | 'medium' | 'weak';
// ช่วงที่ใช้บอกระยะคร่าว ๆ บนหน้าจอเท่านั้น ไม่ใช่เกณฑ์ของผู้ผลิต
export const signalStrength = (rssi: number): SignalStrength => (rssi >= -65 ? 'strong' : rssi >= -80 ? 'medium' : 'weak');

export class DeviceScanner {
  private seen = new Map<string, FoundDevice>();
  private everything = false;
  private knownName: string | null = null;

  constructor(private readonly driver: InspectDriver) {}

  /** everything รวมเครื่องที่ไม่บอกชื่อด้วย ส่วน knownName คือชื่อของสายรัดที่จำไว้ มีแล้วจะแสดงเฉพาะเครื่องที่ตรงชื่อ */
  async start(everything: boolean, knownName: string | null = null): Promise<void> {
    this.seen.clear();
    this.everything = everything;
    this.knownName = knownName;
    this.driver.showEverything?.(everything, knownName);
    await this.driver.startScan(SCAN_SECONDS);
  }

  stop(): Promise<void> {
    return this.driver.stopScan();
  }

  /** คืนรายการที่แสดงได้ หรือ null เมื่อประกาศนี้ไม่ทำให้รายการเปลี่ยน */
  add(ad: Advertisement): FoundDevice[] | null {
    const old = this.seen.get(ad.id);
    const veepooSignal = old?.veepooSignal || (ad.companyIds?.includes(VEEPOO_COMPANY_ID) ?? null);
    const connectedElsewhere = ad.connectedElsewhere ?? old?.connectedElsewhere ?? false;
    const name = ad.name ?? old?.name ?? null;
    // ยังไม่มีหลักฐานว่า LOOP ประกาศรหัส 0xF8F8 จึงแสดงทุกเครื่องที่มีชื่อ ไม่ซ่อนเครื่องที่ไม่ส่งรหัสนี้
    const wanted = connectedElsewhere || this.everything || (name !== null && (this.knownName === null || name === this.knownName));
    if (!veepooSignal && !wanted) return null;
    this.seen.set(ad.id, { id: ad.id, name, rssi: ad.rssi ?? null, veepooSignal, connectedElsewhere });
    return this.list();
  }

  find(id: string): FoundDevice | undefined {
    return this.seen.get(id);
  }

  /** ตระกูล Veepoo และเครื่องที่แอปอื่นต่ออยู่ขึ้นก่อน ลำดับอื่นตามที่พบ รายการจึงไม่กระโดดใต้นิ้วเมื่อสัญญาณแกว่ง */
  private list(): FoundDevice[] {
    const all = [...this.seen.values()];
    const likely = (d: FoundDevice) => d.veepooSignal || d.connectedElsewhere;
    return [...all.filter(likely), ...all.filter((d) => !likely(d))];
  }
}
