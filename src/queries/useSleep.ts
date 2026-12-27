// การนอนของแต่ละคืน แยกค่าที่วัดจากเวลาบนเตียงที่ผู้ใช้กรอกเอง
import { readRecords, sleepStages } from '@/db/healthRecords';
import { database } from '@/db/open';
import { readPreferences } from '@/db/profile';
import type { HealthRecord, SleepStage } from '@/engine/record';
import { mainSleepByNight, nightOf } from '@/engine/scores';
import { addDays, minutesBetween, type LocalDay } from '@/engine/time';
import { dayWindow, sleepOf } from './useMetric';
import { useLive, type Live } from './useLive';

export interface Night {
  /** วันที่ตื่น */
  day: LocalDay;
  record: HealthRecord<'sleep_session'>;
  minutesInBed: number;
  /** null เมื่อไม่ได้วัด เช่น ค่าที่กรอกเอง */
  minutesAsleep: number | null;
}

export interface NightDetail {
  night: Night | null;
  stages: { stage: SleepStage; startedAt: string; endedAt: string }[];
  score: HealthRecord<'sleep_score'> | null;
  goalMinutes: number;
}

const toNight = (day: LocalDay, record: HealthRecord<'sleep_session'>): Night => ({
  day, record, minutesInBed: minutesBetween(record.measuredAt, record.measuredEndAt!), minutesAsleep: sleepOf(record).asleep_minutes,
});

async function nights(from: LocalDay, to: LocalDay): Promise<Night[]> {
  const db = await database();
  // คืนที่ตื่นวันแรกของช่วงอาจเข้านอนตั้งแต่วันก่อนหน้า
  const records = await readRecords(db, { types: ['sleep_session'], ...dayWindow(addDays(from, -1), to) });
  return [...mainSleepByNight(records.filter((r) => r.measuredEndAt), await readPreferences(db))]
    .filter(([day]) => day >= from && day <= to)
    .map(([day, record]) => toNight(day, record))
    .sort((a, b) => b.day.localeCompare(a.day));
}

const TABLES = ['sleep_records', 'score_records', 'user_preferences'];

export function useNight(day: LocalDay): Live<NightDetail> {
  return useLive(TABLES, day, async () => {
    const db = await database();
    const [night = null] = await nights(day, day);
    const scores = await readRecords(db, { types: ['sleep_score'], ...dayWindow(day, day), limit: 1 });
    return {
      night,
      stages: night ? await sleepStages(db, night.record.id) : [],
      score: scores[0] ?? null,
      goalMinutes: (await readPreferences(db)).goals.sleepMinutes,
    };
  });
}

/** เรียงจากคืนล่าสุด คืนที่ไม่มีข้อมูลไม่อยู่ในรายการ */
export function useNights(from: LocalDay, to: LocalDay): Live<{ from: LocalDay; to: LocalDay; nights: Night[] }> {
  return useLive(TABLES, `${from}|${to}`, async () => ({ from, to, nights: await nights(from, to) }));
}

export { nightOf };
