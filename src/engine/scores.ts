// คิดคะแนนของวันที่ข้อมูลเปลี่ยน แล้วบันทึกเป็นระเบียน "คำนวณ" ที่บอกว่าใช้ระเบียนใดบ้าง
// ถ้าข้อมูลไม่พอจะไม่มีคะแนน ไม่ใช่คะแนนประมาณ
import { healthScore, activityScore, HEALTH_FORMULA } from '../analytics/healthScore';
import { recoveryScore, RECOVERY_FORMULA } from '../analytics/recoveryScore';
import { sleepScore, SLEEP_FORMULA, type Score } from '../analytics/sleepScore';
import { BASELINE_DAYS } from '../analytics/baseline';
import { readRecords } from '../db/healthRecords';
import { database } from '../db/open';
import { readPreferences, readProfile, type Preferences } from '../db/profile';
import { summarizeDays } from './dailySummary';
import { ingest, setAfterIngest } from './ingest';
import type { DataType, Draft, HealthRecord } from './record';
import { fromMainSource, withoutRepeatedSessions } from './sourcePriority';
import { addDays, dayBounds, daysBetween, localDay, minuteOfDay, minutesBetween, type LocalDay } from './time';

const SCORE_INPUTS = new Set<DataType>(['sleep_session', 'hrv', 'resting_heart_rate', 'steps', 'active_minutes']);

/** วันของคืนนั้นคือวันที่ตื่น */
export const nightOf = (r: HealthRecord): LocalDay => localDay(r.measuredEndAt ?? r.measuredAt, r.timezone);

/** กึ่งกลางการนอนเป็นนาทีเทียบกับเที่ยงคืนของวันที่ตื่น 23:00–07:00 ได้ 180 และ 20:00–23:00 ได้ติดลบ */
export function sleepMidpoint(r: HealthRecord<'sleep_session'>): number {
  const middle = Date.parse(r.measuredAt) + (Date.parse(r.measuredEndAt!) - Date.parse(r.measuredAt)) / 2;
  return minuteOfDay(middle, r.timezone) + 1440 * daysBetween(nightOf(r), localDay(middle, r.timezone));
}

/** การนอนหลักของแต่ละคืน คือช่วงที่ยาวที่สุดของคืนนั้นจากแหล่งหลัก */
export function mainSleepByNight(records: readonly HealthRecord<'sleep_session'>[], prefs: Preferences): Map<LocalDay, HealthRecord<'sleep_session'>> {
  const nights = new Map<LocalDay, HealthRecord<'sleep_session'>>();
  const length = (r: HealthRecord) => minutesBetween(r.measuredAt, r.measuredEndAt!);
  for (const record of withoutRepeatedSessions(records, prefs.sourcePriority)) {
    const known = nights.get(nightOf(record));
    if (!known || length(record) > length(known)) nights.set(nightOf(record), record);
  }
  return nights;
}

const draft = (
  dataType: 'sleep_score' | 'recovery_score' | 'health_score',
  day: LocalDay,
  timezone: string,
  score: Score,
  formulaVersion: string,
  derivedFrom: string[],
  extra: Record<string, unknown>,
): Draft => ({
  dataType,
  value: score.value,
  unit: 'score',
  at: { local: `${day}T00:00:00` },
  timezone,
  origin: 'computed',
  sourcePlatform: 'loop_health',
  connectionMethod: 'internal',
  // เวลาที่คำนวณเป็นเลขเวอร์ชัน การคำนวณครั้งหลังจึงแทนครั้งก่อนของวันเดียวกัน
  sourceVersion: Date.now(),
  derivedFrom,
  dedupe: { kind: 'computed', day, formulaVersion },
  details: { formula_version: formulaVersion, inputs_complete: score.complete, contributors: { parts: score.parts, ...extra } },
});

export async function computeScores(day: LocalDay): Promise<Draft[]> {
  const db = await database();
  const prefs = await readPreferences(db);
  const { timezone } = await readProfile(db);
  const from = dayBounds(addDays(day, -BASELINE_DAYS - 1), timezone).start;
  const to = dayBounds(addDays(day, 1), timezone).start;
  const read = <T extends DataType>(...types: T[]) => readRecords(db, { types, from, to, onlyValid: true, order: 'asc' });

  const drafts: Draft[] = [];
  const nights = mainSleepByNight(await read('sleep_session'), prefs);
  const night = nights.get(day);

  let sleep: Score | null = null;
  // เวลานอนที่กรอกเองไม่มีเวลาหลับจริง (asleep_minutes ว่าง) จึงไม่มีคะแนน
  if (night?.details.asleep_minutes) {
    const earlier = [...nights]
      .filter(([d, r]) => d < day && d >= addDays(day, -14) && r.details.asleep_minutes !== null)
      .map(([, r]) => sleepMidpoint(r));
    sleep = sleepScore(
      { asleepMinutes: night.details.asleep_minutes, awakeMinutes: night.details.awake_minutes, midpoint: sleepMidpoint(night) },
      prefs.goals.sleepMinutes,
      earlier,
    );
    if (sleep) drafts.push(draft('sleep_score', day, timezone, sleep, SLEEP_FORMULA, [night.id], { goal_minutes: prefs.goals.sleepMinutes }));
  }

  const { score: recovery, ids } = await recoveryFor(day, sleep, read);
  if (recovery) drafts.push(draft('recovery_score', day, timezone, recovery, RECOVERY_FORMULA, night ? [night.id, ...ids] : ids, {}));

  const steps = (await read('steps')).filter((r) => localDay(r.measuredAt, r.timezone) === day);
  const total = summarizeDays(steps, prefs.sourcePriority)[0];
  const health = healthScore(sleep?.value ?? null, recovery?.value ?? null, total ? activityScore(total.value, prefs.goals.steps) : null);
  if (health) {
    const used = fromMainSource(steps, prefs.sourcePriority).map((r) => r.id);
    drafts.push(draft('health_score', day, timezone, health, HEALTH_FORMULA, [night!.id, ...ids, ...used], { goal_steps: prefs.goals.steps }));
  }
  return drafts;
}

type Reader = <T extends DataType>(...types: T[]) => Promise<HealthRecord<T>[]>;

/** ค่าวันนี้กับประวัติต้องมาจากแหล่งและวิธีวัดเดียวกัน จึงยึดตามระเบียนของคืนนี้ */
async function recoveryFor(day: LocalDay, sleep: Score | null, read: Reader): Promise<{ score: Score | null; ids: string[] }> {
  const ids: string[] = [];
  const series = <T extends DataType>(records: HealthRecord<T>[], same: (a: HealthRecord<T>, b: HealthRecord<T>) => boolean) => {
    const today = fromMainSource(records.filter((r) => r.value !== null && nightOf(r) === day)).at(-1);
    if (!today) return null;
    ids.push(today.id);
    const history = records.filter((r) => r.value !== null && nightOf(r) < day && r.sourcePlatform === today.sourcePlatform && same(r, today));
    return { today, history: summarizeDays(history).map((d) => d.value) };
  };
  const hrv = series(await read('hrv'), (a, b) => a.details.method === b.details.method);
  const rest = series(await read('resting_heart_rate'), () => true);
  const score = recoveryScore({
    sleepScore: sleep?.value ?? null,
    hrv: hrv && { method: hrv.today.details.method, historyMethod: hrv.today.details.method, today: hrv.today.value!, history: hrv.history },
    restingHeartRate: rest && { today: rest.today.value!, history: rest.history },
    // ภาระกิจกรรมต้องใช้ระดับความหนักของแต่ละนาที ซึ่งเริ่มมีใน Phase 4
    load: null,
  });
  return { score, ids };
}

/** เปิดใช้การคิดคะแนนอัตโนมัติหลังบันทึกข้อมูล เรียกครั้งเดียวตอนเปิดแอป */
export function startScoring(): void {
  setAfterIngest(async ({ days, types }) => {
    if (![...types].some((t) => SCORE_INPUTS.has(t))) return;
    const drafts: Draft[] = [];
    for (const day of [...days].sort()) drafts.push(...(await computeScores(day)));
    if (drafts.length) await ingest(drafts);
  });
}
