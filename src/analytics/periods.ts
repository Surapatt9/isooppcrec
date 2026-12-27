// แบ่งช่วงวันเป็นวัน สัปดาห์ เดือน ไตรมาส หรือปี สำหรับหน้าประวัติ ช่วงที่ไม่มีข้อมูลได้ null ไม่ใช่ 0
import { addDays, dayRange, daysBetween, type LocalDay } from '../engine/time';
import type { DayValue } from './trends';
import { mean } from './baseline';

export type Grain = 'day' | 'week' | 'month' | 'quarter' | 'year';
export interface Period {
  from: LocalDay;
  to: LocalDay;
}

const pad = (n: number) => String(n).padStart(2, '0');
const parts = (day: LocalDay) => day.split('-').map(Number) as [number, number, number];

/** วันแรกของเดือน เลื่อนไปข้างหน้าหรือถอยหลังได้ */
export function monthStart(day: LocalDay, shift = 0): LocalDay {
  const [year, month] = parts(day);
  const index = year * 12 + (month - 1) + shift;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}-01`;
}

const MONTHS: Partial<Record<Grain, number>> = { month: 1, quarter: 3, year: 12 };

/** ช่วงติดกัน count ช่วง ช่วงสุดท้ายมีวันที่ to อยู่ สัปดาห์นับถอยหลังทีละ 7 วันจาก to */
export function lastPeriods(grain: Grain, to: LocalDay, count: number): Period[] {
  return Array.from({ length: count }, (_, i) => {
    const back = count - 1 - i;
    if (grain === 'day') return { from: addDays(to, -back), to: addDays(to, -back) };
    if (grain === 'week') return { from: addDays(to, -7 * back - 6), to: addDays(to, -7 * back) };
    const size = MONTHS[grain]!;
    const [, month] = parts(to);
    const start = monthStart(to, -((month - 1) % size) - size * back);
    return { from: start, to: addDays(monthStart(start, size), -1) };
  });
}

/** ช่วงที่ผู้ใช้กำหนดเอง ไม่เกิน 62 วันดูรายวัน ยาวกว่านั้นรวมเป็นสัปดาห์เพื่อให้กราฟอ่านได้ */
export function customPeriods(from: LocalDay, to: LocalDay): Period[] {
  const days = daysBetween(from, to) + 1;
  if (days <= 62) return dayRange(from, to).map((d) => ({ from: d, to: d }));
  return Array.from({ length: Math.ceil(days / 7) }, (_, i) => {
    const end = addDays(from, 7 * i + 6);
    return { from: addDays(from, 7 * i), to: end < to ? end : to };
  });
}

/** ช่วงก่อนหน้าที่ยาวเท่ากันและไม่ทับกัน shift เลื่อนย้อนไปอีกกี่วัน */
export function periodsBefore(grain: Grain | 'custom', now: readonly Period[], shift = 0): Period[] {
  const end = addDays(now[0]!.from, -1 - shift);
  if (grain !== 'custom') return lastPeriods(grain, end, now.length);
  const length = daysBetween(now[0]!.from, now.at(-1)!.to);
  return customPeriods(addDays(end, -length), end);
}

export interface PeriodValue extends Period {
  /** ค่าเฉลี่ยของวันที่มีข้อมูล */
  value: number | null;
  days: number;
}

export function averageByPeriod(periods: readonly Period[], values: readonly DayValue[]): PeriodValue[] {
  return periods.map((p) => {
    const inside = values.filter((v) => v.day >= p.from && v.day <= p.to).map((v) => v.value);
    return { ...p, value: inside.length ? mean(inside) : null, days: inside.length };
  });
}
