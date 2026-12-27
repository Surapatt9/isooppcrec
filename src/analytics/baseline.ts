// ค่าปกติของผู้ใช้เอง จาก 28 วันล่าสุดก่อนวันที่กำลังดู ต้องมีอย่างน้อย 14 คืน
export const BASELINE_DAYS = 28;
export const BASELINE_MIN_NIGHTS = 14;

export interface Baseline {
  mean: number;
  sd: number;
  nights: number;
  /** ช่วงปกติที่แสดงบนกราฟ */
  low: number;
  high: number;
}

export const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

export function standardDeviation(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, x) => sum + (x - m) ** 2, 0) / (values.length - 1));
}

/** คืน null เมื่อยังไม่ครบ 14 คืน ผู้เรียกต้องส่งค่าจากวิธีวัดและแหล่งเดียวกันเท่านั้น */
export function baseline(values: readonly number[]): Baseline | null {
  const usable = values.filter(Number.isFinite);
  if (usable.length < BASELINE_MIN_NIGHTS) return null;
  const m = mean(usable);
  const sd = standardDeviation(usable);
  return { mean: m, sd, nights: usable.length, low: m - sd, high: m + sd };
}

/** ห่างจากปกติกี่ SD คืน null ถ้าทุกคืนเท่ากันหมด เพราะหารไม่ได้ (ค่าขั้นต่ำของ SD จะกำหนดใน Phase 5) */
export function zScore(today: number, base: Baseline): number | null {
  return base.sd > 0 ? (today - base.mean) / base.sd : null;
}
