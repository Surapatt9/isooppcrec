// RMSSD จากช่วงห่างการเต้นดิบ และตัวกันไม่ให้ค่า HRV คนละวิธีวัดปนกัน
import type { HrvMethod } from '../engine/record';

/** ช่วงห่างที่เป็นไปได้ของหัวใจคน (20–200 ครั้ง/นาที) */
const PLAUSIBLE_MS = [300, 3000] as const;
/** ช่วงที่ต่างจากช่วงก่อนหน้าเกิน 20% มักเป็นจังหวะที่อ่านพลาดหรือเต้นแทรก จึงไม่นำมาคิด */
const MAX_JUMP = 0.2;
const MIN_PAIRS = 20;

export function rmssd(rrMs: readonly number[]): number | null {
  const squares: number[] = [];
  for (let i = 1; i < rrMs.length; i++) {
    const previous = rrMs[i - 1]!;
    const current = rrMs[i]!;
    const usable = [previous, current].every((x) => x >= PLAUSIBLE_MS[0] && x <= PLAUSIBLE_MS[1]);
    if (usable && Math.abs(current - previous) <= MAX_JUMP * previous) squares.push((current - previous) ** 2);
  }
  // คู่ที่เหลือน้อยกว่านี้ให้ค่าที่แกว่งมาก จึงไม่คืนตัวเลข
  if (squares.length < MIN_PAIRS || squares.length < 0.5 * (rrMs.length - 1)) return null;
  return Math.sqrt(squares.reduce((a, b) => a + b, 0) / squares.length);
}

export interface HrvReading {
  method: HrvMethod;
  value: number;
}

export class MixedHrvMethodsError extends Error {
  override name = 'MixedHrvMethodsError';
}

/** ชุดที่จะนำไปเฉลี่ยหรือเทียบกันต้องวัดด้วยวิธีเดียว SDNN กับ RMSSD แปลงหากันไม่ได้ */
export function sameMethod(readings: readonly HrvReading[]): HrvMethod | null {
  const methods = new Set(readings.map((r) => r.method));
  if (methods.size > 1) throw new MixedHrvMethodsError([...methods].join(', '));
  return readings[0]?.method ?? null;
}

export const METHOD_NAMES: Record<HrvMethod, string> = {
  sdnn: 'SDNN',
  rmssd: 'RMSSD',
  rr_series: 'RR',
  vendor_unspecified: '?',
};
