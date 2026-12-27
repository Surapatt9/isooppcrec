// ถอดค่าของช่องชีพจรมาตรฐาน (Heart Rate Measurement, 2A37) ตามข้อกำหนด Heart Rate Service ของ Bluetooth SIG
// เป็นรูปแบบสาธารณะที่ทุกยี่ห้อใช้เหมือนกัน ไม่เกี่ยวกับโปรโตคอลของผู้ผลิตซึ่งยังไม่เริ่มถอด
import type { GattService } from '../../modules/majdomo-loop-ble';

export interface HeartRateReading {
  /** null คือเครื่องส่ง 0 ซึ่งแปลว่ายังวัดไม่ได้ */
  bpm: number | null;
  /** เซนเซอร์แนบผิวอยู่หรือไม่ null คือเครื่องนี้ไม่บอก */
  onSkin: boolean | null;
}

const WIDE_VALUE = 0x01;
const TOUCHING = 0x02;
const KNOWS_TOUCH = 0x04;

/** คืน null เมื่อข้อมูลสั้นเกินกว่าจะเป็นค่าชีพจร */
export function readHeartRate(bytes: Uint8Array): HeartRateReading | null {
  const flags = bytes[0];
  if (flags === undefined) return null;
  const wide = (flags & WIDE_VALUE) !== 0;
  if (bytes.length < (wide ? 3 : 2)) return null;
  const bpm = wide ? bytes[1]! | (bytes[2]! << 8) : bytes[1]!;
  return { bpm: bpm || null, onSkin: flags & KNOWS_TOUCH ? (flags & TOUCHING) !== 0 : null };
}

/** สายรัดเปิดช่องชีพจรมาตรฐานให้รับค่าต่อเนื่องหรือไม่ รหัสในรายการต้องย่อด้วย shortUuid แล้ว */
export const sendsHeartRate = (services: readonly GattService[]): boolean =>
  services.some((s) => s.uuid === '180D' && s.characteristics.some((c) => c.uuid === '2A37' && c.properties.includes('notify')));
