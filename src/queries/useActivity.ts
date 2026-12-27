// ก้าว พลังงาน และการออกกำลังกาย ใช้แหล่งหลักแหล่งเดียวต่อวัน จึงไม่บวกก้าวของสองเครื่อง
import { readRecords } from '@/db/healthRecords';
import { database } from '@/db/open';
import { readPreferences, type Goals } from '@/db/profile';
import type { DaySummary } from '@/engine/dailySummary';
import type { HealthRecord } from '@/engine/record';
import { withoutRepeatedSessions } from '@/engine/sourcePriority';
import { addDays, type LocalDay } from '@/engine/time';
import { dayWindow, readDaily } from './useMetric';
import { useLive, type Live } from './useLive';

export const MOVEMENT = ['steps', 'distance', 'active_minutes', 'active_calories', 'total_calories'] as const;
export type Movement = (typeof MOVEMENT)[number];

export interface ActivityDays {
  from: LocalDay;
  to: LocalDay;
  goals: Goals;
  days: Record<Movement, DaySummary[]>;
  /** ช่วงก่อนหน้าที่ยาวเท่ากัน */
  stepsBefore: DaySummary[];
}

export function useActivity(from: LocalDay, to: LocalDay, length: number): Live<ActivityDays> {
  return useLive(['activity_records', 'user_preferences'], `${from}|${to}`, async () => {
    const db = await database();
    const prefs = await readPreferences(db);
    const days = {} as Record<Movement, DaySummary[]>;
    for (const type of MOVEMENT) days[type] = await readDaily(db, type, from, to, prefs);
    return { from, to, goals: prefs.goals, days, stepsBefore: await readDaily(db, 'steps', addDays(from, -length), addDays(from, -1), prefs) };
  });
}

/** เรียงจากครั้งล่าสุด กิจกรรมเดียวกันจากสองแหล่งนับครั้งเดียว */
export function useWorkouts(from: LocalDay, to: LocalDay): Live<HealthRecord<'workout'>[]> {
  return useLive(['workout_records', 'user_preferences'], `${from}|${to}`, async () => {
    const db = await database();
    const records = await readRecords(db, { types: ['workout'], ...dayWindow(from, to) });
    return withoutRepeatedSessions(records, (await readPreferences(db)).sourcePriority).reverse();
  });
}
