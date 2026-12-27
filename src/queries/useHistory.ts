// ประวัติทุกหมวด: กราฟตามช่วง เทียบสองช่วง รายการ ค้นหา และไฟล์ส่งออก
import { averageByPeriod, customPeriods, lastPeriods, periodsBefore, type Grain, type Period, type PeriodValue } from '@/analytics/periods';
import { summarize, type DayValue, type Summary } from '@/analytics/trends';
import { hasMeasuredSleep, mealContexts, readRecords, recordSummary } from '@/db/healthRecords';
import { database } from '@/db/open';
import { readPreferences } from '@/db/profile';
import { groupByDay, isSummed, summarizeDays } from '@/engine/dailySummary';
import { KINDS, mealGroup, tableOf, type DataType, type HealthRecord, type Kind, type Origin } from '@/engine/record';
import { mainSleepByNight } from '@/engine/scores';
import { withoutRepeatedSessions } from '@/engine/sourcePriority';
import { addDays, minutesBetween, type LocalDay } from '@/engine/time';
import type { Format, Translate } from '@/i18n';
import { describe } from '@/i18n/describe';
import { makeBackup, PASSPHRASE_MIN } from '@/reports/backupFile';
import { exportCsv } from '@/reports/exportCsv';
import { exportPdf } from '@/reports/exportPdf';
import { shareFile } from '@/reports/share';
import { dayWindow, inOneUnit, pressureOf, sleepOf, workoutOf } from './useMetric';
import { useLive, type Live } from './useLive';

export type { Grain, PeriodValue } from '@/analytics/periods';
export type { Kind, Origin } from '@/engine/record';
export { PASSPHRASE_MIN };

/** ค่าหนึ่งเส้นในกราฟ หมวดหนึ่งมีได้หลายค่า แต่แสดงทีละค่า ไม่ซ้อนแกน */
export const MEASURES = {
  heart: ['heart_rate', 'resting_heart_rate'],
  hrv: ['hrv'],
  ecg: [],
  sleep: ['asleep', 'in_bed'],
  activity: ['workout_minutes', 'steps', 'distance', 'active_minutes', 'active_calories', 'total_calories'],
  body: ['weight', 'body_fat', 'muscle_mass'],
  glucose: ['glucose_before', 'glucose_after', 'glucose_other'],
  pressure: ['systolic', 'diastolic'],
  vitals: ['spo2', 'respiratory_rate', 'skin_temperature', 'body_temperature'],
  scores: ['health_score', 'recovery_score', 'sleep_score'],
} as const satisfies Record<Kind, readonly string[]>;
export type Measure = (typeof MEASURES)[Kind][number];

const TYPE_OF: Partial<Record<Measure, DataType>> = {
  glucose_before: 'blood_glucose', glucose_after: 'blood_glucose', glucose_other: 'blood_glucose', asleep: 'sleep_session', in_bed: 'sleep_session', workout_minutes: 'workout', systolic: 'blood_pressure', diastolic: 'blood_pressure',
};
export const typeOf = (m: Measure): DataType => TYPE_OF[m] ?? (m as DataType);

/** แสดงเป็นแท่งเมื่อเป็นยอดของวัน นอกนั้นเป็นเส้น */
export const isBar = (m: Measure): boolean => m === 'asleep' || m === 'in_bed' || m === 'workout_minutes' || isSummed(typeOf(m));

/** หมวดที่กรอกเองได้แสดงเสมอ หมวดอื่นแสดงเมื่อมีข้อมูลแล้ว */
const ENTERED: readonly Kind[] = ['sleep', 'activity', 'body', 'glucose', 'pressure'];
const ORDER: readonly Kind[] = ['sleep', 'heart', 'hrv', 'ecg', 'activity', 'glucose', 'body', 'pressure', 'vitals', 'scores'];

export interface Category {
  kind: Kind;
  measures: Measure[];
  records: number;
}

export function useCategories(): Live<Category[]> {
  return useLive(null, '', async () => {
    const db = await database();
    const counts = new Map((await recordSummary(db)).map((c) => [c.dataType, c.count]));
    const measuredSleep = await hasMeasuredSleep(db);
    const meals = new Set((await mealContexts(db)).map((meal) => `glucose_${mealGroup(meal)}`));
    return ORDER.flatMap((kind) => {
      const records = KINDS[kind].reduce((sum, type) => sum + (counts.get(type) ?? 0), 0);
      if (!records && !ENTERED.includes(kind)) return [];
      const all = MEASURES[kind] as readonly Measure[];
      const known = all.filter((m) => counts.has(typeOf(m)) && (m !== 'asleep' || measuredSleep) && (typeOf(m) !== 'blood_glucose' || meals.has(m)));
      return [{ kind, measures: known.length ? known : all.slice(0, 1), records }];
    });
  });
}

/** ค่ารายวันของหนึ่งเส้น จากแหล่งหลักแหล่งเดียว */
async function dailyValues(measure: Measure, from: LocalDay, to: LocalDay): Promise<DayValue[]> {
  const db = await database();
  const prefs = await readPreferences(db);
  const type = typeOf(measure);
  const start = type === 'sleep_session' ? addDays(from, -1) : from;
  const records = await readRecords(db, { types: [type], ...dayWindow(start, to), onlyValid: true, order: 'asc' });
  const inside = (d: DayValue) => d.day >= from && d.day <= to;
  if (type === 'sleep_session') {
    const nights = mainSleepByNight((records as HealthRecord<'sleep_session'>[]).filter((r) => r.measuredEndAt), prefs);
    return [...nights]
      .flatMap(([day, r]) => {
        const value = measure === 'asleep' ? sleepOf(r).asleep_minutes : minutesBetween(r.measuredAt, r.measuredEndAt!);
        return value === null ? [] : [{ day, value }];
      })
      .filter(inside)
      .sort((a, b) => a.day.localeCompare(b.day));
  }
  if (type === 'workout') {
    const once = withoutRepeatedSessions(records as HealthRecord<'workout'>[], prefs.sourcePriority);
    return [...groupByDay(once)].map(([day, list]) => ({ day, value: list.reduce((sum, r) => sum + workoutOf(r).duration_seconds / 60, 0) })).filter(inside);
  }
  if (type === 'blood_pressure') {
    const side = measure as 'systolic' | 'diastolic';
    return [...groupByDay(records)].map(([day, list]) => ({ day, value: list.reduce((sum, r) => sum + pressureOf(r)[side], 0) / list.length })).filter(inside);
  }
  if (type === 'blood_glucose') {
    const group = (records as HealthRecord<'blood_glucose'>[]).filter((r) => `glucose_${mealGroup(r.details.meal_context)}` === measure);
    return summarizeDays(inOneUnit(group, prefs.display.glucose), prefs.sourcePriority).filter(inside);
  }
  return summarizeDays(inOneUnit(records, prefs.display.glucose), prefs.sourcePriority).filter(inside);
}

export const COUNTS: Record<Grain, number> = { day: 30, week: 12, month: 12, quarter: 8, year: 5 };

export interface HistoryChoice {
  measure: Measure;
  grain: Grain | 'custom';
  today: LocalDay;
  /** ใช้เมื่อ grain เป็น custom */
  custom: Period;
  /** null คือไม่เทียบ ตัวเลขคือเลื่อนช่วงก่อนหน้าย้อนไปอีกกี่วัน */
  compare: number | null;
}

/** น้อยกว่านี้วันเดียวจะดูเหมือนแนวโน้ม */
export const COMPARE_MIN_DAYS = 3;

export interface HistorySeries {
  measure: Measure;
  grain: Grain | 'custom';
  now: PeriodValue[];
  before: PeriodValue[] | null;
  total: Summary | null;
  totalBefore: Summary | null;
  /** ทั้งสองช่วงมีข้อมูลมากพอให้เทียบ */
  enough: boolean;
}

export function useHistorySeries({ measure, grain, today, custom, compare }: HistoryChoice): Live<HistorySeries> {
  const key = [measure, grain, today, custom.from, custom.to, compare].join('|');
  return useLive([tableOf(typeOf(measure)), 'user_preferences'], key, async () => {
    const now = grain === 'custom' ? customPeriods(custom.from, custom.to) : lastPeriods(grain, today, COUNTS[grain]);
    const before = compare === null ? null : periodsBefore(grain, now, compare);
    const values = await dailyValues(measure, (before ?? now)[0]!.from, now.at(-1)!.to);
    const within = (periods: readonly Period[]) => values.filter((v) => v.day >= periods[0]!.from && v.day <= periods.at(-1)!.to);
    const total = summarize(within(now));
    const totalBefore = before && summarize(within(before));
    const enough = (total?.days ?? 0) >= COMPARE_MIN_DAYS && (totalBefore?.days ?? 0) >= COMPARE_MIN_DAYS;
    return {
      measure, grain, total, totalBefore, enough,
      now: averageByPeriod(now, values),
      before: before && averageByPeriod(before, values),
    };
  });
}

export interface HistoryList {
  records: HealthRecord[];
  more: boolean;
  origins: Origin[];
}

export function useHistoryList(kind: Kind, origin: Origin | 'all', limit: number): Live<HistoryList> {
  return useLive(KINDS[kind].map(tableOf), `${kind}|${origin}|${limit}`, async () => {
    const db = await database();
    const types = KINDS[kind] as readonly DataType[];
    const found = await readRecords(db, { types, origins: origin === 'all' ? undefined : [origin], limit: limit + 1 });
    const origins: Origin[] = [];
    for (const one of ['device', 'platform', 'manual', 'computed'] as const) {
      if ((await readRecords(db, { types, origins: [one], limit: 1 })).length) origins.push(one);
    }
    return { records: found.slice(0, limit), more: found.length > limit, origins };
  });
}

/** ค้นจากชื่อ วันที่ ค่า และที่มา ในข้อความแบบเดียวกับที่ผู้ใช้เห็นบนจอ */
const SEARCHED = 5000;
export const SHOWN_HITS = 20;

export function useHistorySearch(text: string, t: Translate, format: Format): Live<{ hits: HealthRecord[]; total: number }> {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return useLive(null, words.join(' '), async () => {
    if (!words.length) return { hits: [], total: 0 };
    const all = await readRecords(await database(), { types: Object.values(KINDS).flat() as DataType[], limit: SEARCHED });
    const hits = all.filter((r) => {
      const d = describe(r, t, format);
      const day = r.measuredAt;
      const hay = [
        d.name, t(`type.${r.dataType}`), d.shown.value, d.shown.unit, d.detail ?? '', format.when(day, r.timezone), format.dayOf(r), t(`origin.${r.origin}`),
      ].join(' ').toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    return { hits: hits.slice(0, SHOWN_HITS), total: hits.length };
  });
}

/** สร้างไฟล์แล้วเปิดหน้าบันทึกหรือแชร์ของมือถือ คืน false เมื่อไม่มีข้อมูลให้ส่งออก */
export async function exportRecords(what: Kind | 'all', format: 'csv' | 'pdf'): Promise<boolean> {
  const types = (what === 'all' ? Object.values(KINDS).flat() : [...KINDS[what]]) as DataType[];
  if (!(await readRecords(await database(), { types, limit: 1 })).length) return false;
  await shareFile(await (format === 'csv' ? exportCsv : exportPdf)({ types, label: what }));
  return true;
}

export async function exportBackup(passphrase: string): Promise<void> {
  await shareFile(await makeBackup(passphrase));
}
