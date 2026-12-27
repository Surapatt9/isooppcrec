// คะแนนการนอน 3 ส่วน สูตรอยู่ใน docs/SYSTEM_ARCHITECTURE.md หัวข้อ 7 เป็นข้อเสนอของโปรเจกต์ ไม่ใช่ผลตรวจทางการแพทย์
export const SLEEP_FORMULA = 'sleep-1';
/** น้อยกว่านี้ยังบอกไม่ได้ว่านอนสม่ำเสมอหรือไม่ */
export const CONSISTENCY_MIN_NIGHTS = 7;

export interface SleepNight {
  asleepMinutes: number;
  awakeMinutes: number | null;
  /** กึ่งกลางการนอน เป็นนาทีนับจากเที่ยงคืนตามเวลาท้องถิ่น ติดลบได้ถ้าก่อนเที่ยงคืน */
  midpoint: number;
}

export interface Part {
  key: string;
  points: number;
  max: number;
}
export interface Score {
  value: number;
  parts: Part[];
  complete: boolean;
}

const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

export function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const half = s.length >> 1;
  return s.length % 2 ? s[half]! : (s[half - 1]! + s[half]!) / 2;
}

/** previousMidpoints คือกึ่งกลางการนอนของ 14 วันก่อนหน้า ไม่รวมคืนนี้ */
export function sleepScore(night: SleepNight, goalMinutes: number, previousMidpoints: readonly number[]): Score | null {
  if (!(night.asleepMinutes > 0) || !(goalMinutes > 0)) return null;
  const parts: Part[] = [{ key: 'duration', points: Math.min(50, (50 * night.asleepMinutes) / goalMinutes), max: 50 }];

  if (night.awakeMinutes !== null) {
    const efficiency = night.asleepMinutes / (night.asleepMinutes + night.awakeMinutes);
    parts.push({ key: 'efficiency', points: 25 * clamp((efficiency - 0.7) / 0.2, 0, 1), max: 25 });
  }
  if (previousMidpoints.length >= CONSISTENCY_MIN_NIGHTS) {
    const off = Math.abs(night.midpoint - median(previousMidpoints));
    parts.push({ key: 'consistency', points: 25 * clamp(1 - off / 120, 0, 1), max: 25 });
  }

  const max = parts.reduce((sum, p) => sum + p.max, 0);
  const points = parts.reduce((sum, p) => sum + p.points, 0);
  return { value: Math.round((points / max) * 100), parts, complete: parts.length === 3 };
}
