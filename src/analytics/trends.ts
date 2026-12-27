// ค่าเฉลี่ย ต่ำสุด สูงสุด และการเทียบสองช่วง วันที่ไม่มีข้อมูลจะข้ามไป ไม่นับเป็น 0
import { mean } from './baseline';

export interface DayValue {
  day: string;
  value: number;
}

export interface Summary {
  average: number;
  min: number;
  max: number;
  /** จำนวนวันที่มีข้อมูล */
  days: number;
}

export function summarize(values: readonly DayValue[]): Summary | null {
  if (!values.length) return null;
  const list = values.map((v) => v.value);
  return { average: mean(list), min: Math.min(...list), max: Math.max(...list), days: list.length };
}

export interface Comparison {
  now: Summary | null;
  before: Summary | null;
  /** ค่าเฉลี่ยต่างกันเท่าใด มีเฉพาะเมื่อทั้งสองช่วงมีข้อมูลพอ */
  difference: number | null;
}

/** ต้องมีข้อมูลอย่างน้อยครึ่งหนึ่งของแต่ละช่วงจึงจะเทียบกัน ไม่อย่างนั้นวันเดียวจะดูเหมือนแนวโน้ม */
export function compare(now: readonly DayValue[], before: readonly DayValue[], daysInPeriod: number): Comparison {
  const a = summarize(now);
  const b = summarize(before);
  const enough = (s: Summary | null) => !!s && s.days >= Math.max(1, daysInPeriod / 2);
  return { now: a, before: b, difference: enough(a) && enough(b) ? a!.average - b!.average : null };
}

export const inPeriod = (values: readonly DayValue[], from: string, to: string): DayValue[] =>
  values.filter((v) => v.day >= from && v.day <= to);
