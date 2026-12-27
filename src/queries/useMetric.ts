// ค่าย้อนหลังของข้อมูลหนึ่งชนิด พร้อมหน่วย เวลา และที่มา ใช้แหล่งหลักแหล่งเดียวต่อวัน
import { baseline, type Baseline, BASELINE_DAYS } from '@/analytics/baseline';
import { latestRecord, readRecords } from '@/db/healthRecords';
import { database } from '@/db/open';
import { readPreferences, type Display, type Preferences } from '@/db/profile';
import { summarizeDays, type DaySummary } from '@/engine/dailySummary';
import { glucoseIn } from '@/engine/normalize';
import { tableOf, type DataType, type Details, type HealthRecord } from '@/engine/record';
import { fromMainSource } from '@/engine/sourcePriority';
import { addDays, dayBounds, phoneTimezone, toUtc, type LocalDay } from '@/engine/time';
import type { Db } from '@/db/open';
import { useLive, type Live } from './useLive';

export type { DaySummary } from '@/engine/dailySummary';

/** ช่วงวันแบบรวมวันแรกและวันสุดท้าย เผื่อขอบหนึ่งวันสำหรับค่าที่วัดในเขตเวลาอื่น */
export function dayWindow(from: LocalDay, to: LocalDay): { from: string; to: string } {
  const tz = phoneTimezone();
  return { from: dayBounds(from, tz).start, to: dayBounds(addDays(to, 1), tz).start };
}

/** น้ำตาลเก็บตามหน่วยที่วัด แปลงให้เป็นหน่วยเดียวกันก่อนเฉลี่ยหรือวาดกราฟ */
export function inOneUnit<T extends HealthRecord>(records: readonly T[], glucose: Display['glucose']): T[] {
  return records.map((r) => (r.dataType === 'blood_glucose' && r.value !== null ? { ...r, value: glucoseIn(r.value, r.unit, glucose), unit: glucose } : r));
}

export async function readDaily(db: Db, dataType: DataType, from: LocalDay, to: LocalDay, prefs: Preferences): Promise<DaySummary[]> {
  const records = await readRecords(db, { types: [dataType], ...dayWindow(from, to), onlyValid: true, order: 'asc' });
  return summarizeDays(inOneUnit(records, prefs.display.glucose), prefs.sourcePriority);
}

/** ทุกครั้งที่วัด เรียงจากใหม่ไปเก่า */
export function useRecords<T extends DataType>(types: readonly T[], from: LocalDay | null, to: LocalDay, limit?: number): Live<HealthRecord<T>[]> {
  return useLive([...types.map(tableOf), 'user_preferences'], `${types.join()}|${from}|${to}|${limit}`, async () => {
    const window = dayWindow(from ?? '2005-01-01', to);
    return readRecords(await database(), { types, ...window, limit });
  });
}

export interface MetricDays {
  from: LocalDay;
  to: LocalDay;
  days: DaySummary[];
  /** ช่วงปกติจาก 28 วันก่อนวันสุดท้าย มีเมื่อครบ 14 วัน */
  usual: Baseline | null;
}

export function useDaily(dataType: DataType, from: LocalDay, to: LocalDay): Live<MetricDays> {
  return useLive([tableOf(dataType), 'user_preferences'], `${dataType}|${from}|${to}`, async () => {
    const db = await database();
    const prefs = await readPreferences(db);
    const before = await readDaily(db, dataType, addDays(to, -BASELINE_DAYS), addDays(to, -1), prefs);
    return { from, to, days: await readDaily(db, dataType, from, to, prefs), usual: baseline(before.map((d) => d.value)) };
  });
}

export interface TimedValue {
  at: number;
  value: number;
}
export interface MetricDay {
  day: LocalDay;
  points: TimedValue[];
  source: Pick<HealthRecord, 'origin' | 'sourcePlatform'> | null;
}

/** ค่าระหว่างวันของแหล่งหลัก ใช้วาดเส้นชีพจร */
export function useWithinDay(dataType: DataType, day: LocalDay): Live<MetricDay> {
  return useLive([tableOf(dataType), 'user_preferences'], `${dataType}|${day}`, async () => {
    const db = await database();
    const { sourcePriority } = await readPreferences(db);
    const records = fromMainSource(await readRecords(db, { types: [dataType], ...dayWindow(day, day), onlyValid: true, order: 'asc' }), sourcePriority);
    return {
      day,
      points: records.flatMap((r) => (r.value === null ? [] : [{ at: Date.parse(r.measuredAt), value: r.value }])),
      source: records.at(-1) ?? null,
    };
  });
}

/** ค่าล่าสุดของแต่ละชนิด ไม่มีคือไม่เคยมีค่า */
export function useLatest<T extends DataType>(types: readonly T[]): Live<Partial<Record<T, HealthRecord>>> {
  return useLive(types.map(tableOf), types.join(), async () => {
    const db = await database();
    const now = toUtc(Date.now() + 5 * 60_000);
    const found: Partial<Record<T, HealthRecord>> = {};
    for (const type of types) {
      const record = await latestRecord(db, type, now);
      if (record) found[type] = record;
    }
    return found;
  });
}

export const pressureOf = (r: HealthRecord) => r.details as Details['blood_pressure_records'];
export const glucoseOf = (r: HealthRecord) => r.details as Details['blood_glucose_records'];
export const workoutOf = (r: HealthRecord) => r.details as Details['workout_records'];
export const sleepOf = (r: HealthRecord) => r.details as Details['sleep_records'];
