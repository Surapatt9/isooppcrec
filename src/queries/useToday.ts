// ค่าของวันนี้สำหรับหน้าหลักและหน้าสุขภาพ ไม่มีค่าคือ null ไม่ใช่ 0
import { BASELINE_DAYS, BASELINE_MIN_NIGHTS } from '@/analytics/baseline';
import { activityScore } from '@/analytics/healthScore';
import { recordSummary, latestRecord, readRecords } from '@/db/healthRecords';
import { database, type Db } from '@/db/open';
import { readPreferences, type Goals, type Preferences } from '@/db/profile';
import type { DaySummary } from '@/engine/dailySummary';
import type { DataType, HealthRecord } from '@/engine/record';
import { mainSleepByNight } from '@/engine/scores';
import { addDays, minutesBetween, toUtc, type LocalDay } from '@/engine/time';
import { MOVEMENT, type Movement } from './useActivity';
import { dayWindow, readDaily, sleepOf } from './useMetric';
import { useLive, type Live } from './useLive';

const SCORES = ['sleep_score', 'recovery_score', 'health_score'] as const;
const LATEST = [
  'heart_rate', 'resting_heart_rate', 'hrv', 'spo2', 'blood_pressure', 'blood_glucose', 'weight', 'body_fat', 'stress_vendor_score',
  'respiratory_rate', 'skin_temperature', 'workout', 'sleep_session',
] as const satisfies readonly DataType[];
export type LatestType = (typeof LATEST)[number];

export interface Today {
  day: LocalDay;
  goals: Goals;
  /** ยังไม่เคยมีระเบียนใดเลย */
  empty: boolean;
  scores: Record<(typeof SCORES)[number], HealthRecord | null>;
  movement: Record<Movement, DaySummary | null>;
  /** % ของเป้าหมายก้าว */
  activity: number | null;
  heart: DaySummary | null;
  sleep: { minutesInBed: number; minutesAsleep: number | null; record: HealthRecord } | null;
  /** จำนวนคืนที่วัดการนอนได้ใน 28 วันล่าสุด ใช้บอกว่าอีกกี่คืนจึงมีคะแนนการฟื้นตัว */
  measuredNights: number;
  latest: Partial<Record<LatestType, HealthRecord>>;
}
export const NIGHTS_NEEDED = BASELINE_MIN_NIGHTS;

export function useToday(day: LocalDay): Live<Today> {
  return useLive(null, day, async () => {
    const db = await database();
    const prefs = await readPreferences(db);
    const counts = await recordSummary(db);
    const has = new Set(counts.map((c) => c.dataType));
    const movement = {} as Today['movement'];
    for (const type of MOVEMENT) movement[type] = has.has(type) ? await oneDay(db, type, day, prefs) : null;
    const scores = {} as Today['scores'];
    for (const type of SCORES) scores[type] = has.has(type) ? ((await readRecords(db, { types: [type], ...dayWindow(day, day), limit: 1 }))[0] ?? null) : null;
    const latest: Today['latest'] = {};
    const now = toUtc(Date.now() + 5 * 60_000);
    for (const type of LATEST) {
      const record = has.has(type) ? await latestRecord(db, type, now) : null;
      if (record) latest[type] = record;
    }
    const nights = has.has('sleep_session')
      ? mainSleepByNight((await readRecords(db, { types: ['sleep_session'], ...dayWindow(addDays(day, -BASELINE_DAYS), day) })).filter((r) => r.measuredEndAt), prefs)
      : new Map<LocalDay, HealthRecord<'sleep_session'>>();
    const night = nights.get(day);
    return {
      day,
      goals: prefs.goals,
      empty: counts.length === 0,
      scores,
      movement,
      activity: movement.steps ? activityScore(movement.steps.value, prefs.goals.steps) : null,
      heart: has.has('heart_rate') ? await oneDay(db, 'heart_rate', day, prefs) : null,
      sleep: night ? { record: night, minutesInBed: minutesBetween(night.measuredAt, night.measuredEndAt!), minutesAsleep: sleepOf(night).asleep_minutes } : null,
      measuredNights: [...nights.values()].filter((n) => sleepOf(n).asleep_minutes !== null).length,
      latest,
    };
  });
}

async function oneDay(db: Db, type: DataType, day: LocalDay, prefs: Preferences): Promise<DaySummary | null> {
  return (await readDaily(db, type, day, day, prefs)).find((d) => d.day === day) ?? null;
}
