// บันทึก แก้ไข และลบค่าที่ผู้ใช้กรอกเอง ทุกค่าผ่าน src/engine/ingest.ts จึงถูกตรวจเหมือนกันทุกหน้า
import { database } from '@/db/open';
import { readRecords } from '@/db/healthRecords';
import { newId } from '@/engine/ids';
import { ingest } from '@/engine/ingest';
import type { DataType, Details, Draft, HealthRecord, MealContext } from '@/engine/record';
import { localToUtc, minutesBetween, phoneTimezone, toUtc, type IsoUtc, type LocalDay } from '@/engine/time';
import { GLUCOSE_LIMITS, LIMITS, PRESSURE_LIMITS, type Rejection } from '@/engine/validate';
import { t } from '@/i18n';
import { ConsentRequiredError } from '@/privacy/consents';
import { deleteEntry, undoDelete } from '@/privacy/deleteData';
import { showSnack } from '@/ui/Notice';

export type { HealthRecord, MealContext } from '@/engine/record';

/** null คือบันทึกแล้ว นอกนั้นคือเหตุที่บันทึกไม่ได้ ข้อความอยู่ที่ reject.<รหัส> */
export type SaveProblem = Rejection | 'consent' | 'failed' | null;

export const FORM_LIMITS = {
  weight: LIMITS.weight!.usual,
  bodyFat: LIMITS.body_fat!.usual,
  glucose: { 'mg/dL': GLUCOSE_LIMITS['mg/dL'].usual, 'mmol/L': GLUCOSE_LIMITS['mmol/L'].usual },
  pressure: PRESSURE_LIMITS,
} as const;

type ManualDraft = Pick<Draft, 'dataType' | 'value' | 'unit' | 'details'> & { at: IsoUtc; end?: IsoUtc; edited?: HealthRecord };

function toDraft({ edited, at, end, ...rest }: ManualDraft): Draft {
  return {
    ...rest,
    at: { utc: at },
    end: end ? { utc: end } : undefined,
    timezone: edited?.timezone ?? phoneTimezone(),
    origin: 'manual',
    sourcePlatform: 'manual',
    connectionMethod: 'manual',
    // แก้รายการเดิมใช้กุญแจเดิมและเลขเวอร์ชันสูงขึ้น จึงแทนของเดิม ไม่เกิดรายการใหม่
    sourceVersion: edited ? edited.sourceVersion + 1 : 1,
    dedupe: { kind: 'manual', entryId: edited?.sourceRecordId ?? newId() },
  } as Draft;
}

async function save(items: ManualDraft[]): Promise<SaveProblem> {
  try {
    const { rejected } = await ingest(items.map(toDraft));
    if (rejected.length) return rejected[0]!.reason;
    showSnack(t('entry.saved'));
    return null;
  } catch (error) {
    return error instanceof ConsentRequiredError ? 'consent' : 'failed';
  }
}

export const saveGlucose = (e: { value: number; unit: 'mg/dL' | 'mmol/L'; meal: MealContext; at: IsoUtc; edited?: HealthRecord }) =>
  save([{
    dataType: 'blood_glucose', value: e.value, unit: e.unit, at: e.at, edited: e.edited,
    details: { meal_context: e.meal, specimen: (e.edited?.details as Details['blood_glucose_records'] | undefined)?.specimen ?? 'unknown' },
  }]);

export const saveBody = (e: { weightKg: number | null; bodyFat: number | null; at: IsoUtc; edited?: HealthRecord }) =>
  save([
    ...(e.weightKg === null ? [] : [{ dataType: 'weight' as const, value: e.weightKg, unit: 'kg', at: e.at, edited: e.edited?.dataType === 'weight' ? e.edited : undefined, details: {} }]),
    ...(e.bodyFat === null ? [] : [{ dataType: 'body_fat' as const, value: e.bodyFat, unit: '%', at: e.at, edited: e.edited?.dataType === 'body_fat' ? e.edited : undefined, details: {} }]),
  ]);

export const savePressure = (e: { systolic: number; diastolic: number; at: IsoUtc; edited?: HealthRecord }) =>
  save([{
    dataType: 'blood_pressure', value: null, unit: 'mmHg', at: e.at, edited: e.edited,
    details: { systolic: e.systolic, diastolic: e.diastolic, method: 'cuff' },
  }]);

export const SPORTS = ['walking', 'running', 'cycling', 'strength', 'swimming', 'yoga', 'badminton', 'football', 'other'] as const;
export type Sport = (typeof SPORTS)[number];

export const saveWorkout = (e: { sport: Sport; minutes: number; at: IsoUtc; edited?: HealthRecord }) => {
  const known = e.edited?.details as Details['workout_records'] | undefined;
  return save([{
    dataType: 'workout', value: null, unit: 'min', at: e.at, end: toUtc(Date.parse(e.at) + e.minutes * 60_000), edited: e.edited,
    details: {
      sport: e.sport, duration_seconds: e.minutes * 60, distance_m: known?.distance_m ?? null, active_calories_kcal: known?.active_calories_kcal ?? null,
      avg_hr_bpm: known?.avg_hr_bpm ?? null, max_hr_bpm: known?.max_hr_bpm ?? null, has_route: false,
    },
  }]);
};

/** กิจกรรมที่เวลาทับกันอยู่แล้ว ถามก่อนบันทึกเพื่อไม่ให้นับซ้ำ */
export async function overlappingWorkout(at: IsoUtc, minutes: number, editedId?: string): Promise<HealthRecord<'workout'> | null> {
  const start = Date.parse(at);
  const end = start + minutes * 60_000;
  const near = await readRecords(await database(), { types: ['workout'], from: toUtc(start - 86_400_000), to: toUtc(end) });
  return near.find((r) => r.id !== editedId && Date.parse(r.measuredEndAt ?? r.measuredAt) > start) ?? null;
}

/** เวลาบนเตียงที่กรอกเอง ไม่ใช่เวลาหลับ จึงไม่มีระยะการนอนและไม่มีคะแนน */
export const saveSleep = (e: { bed: IsoUtc; wake: IsoUtc; edited?: HealthRecord }) =>
  save([{
    dataType: 'sleep_session', value: null, unit: 'min', at: e.bed, end: e.wake, edited: e.edited,
    details: { asleep_minutes: null, awake_minutes: null, has_stages: false, source_quality_score: null },
  }]);

/** เวลาเข้านอนและตื่นของคืนที่ตื่นในวันนั้น bed เป็นนาทีเทียบกับเที่ยงคืนของวันที่ตื่น ติดลบคือก่อนเที่ยงคืน */
export function sleepTimes(wakeDay: LocalDay, bed: number, wake: number): { bed: IsoUtc; wake: IsoUtc; minutes: number } | null {
  const tz = phoneTimezone();
  const midnight = localToUtc(`${wakeDay}T00:00:00`, tz);
  const up = localToUtc(`${wakeDay}T${clock(wake)}:00`, tz);
  if (!midnight || !up) return null;
  const start = toUtc(Date.parse(midnight.utc) + bed * 60_000);
  return { bed: start, wake: up.utc, minutes: minutesBetween(start, up.utc) };
}

const two = (n: number) => String(n).padStart(2, '0');
/** นาทีของวันเป็น 07:05 รับค่าติดลบได้ */
export const clock = (minutes: number): string => {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${two(Math.floor(m / 60))}:${two(m % 60)}`;
};

/** วันและเวลาที่เลือกในแบบฟอร์ม null เมื่อเวลานั้นไม่มีจริง เช่น ช่วงปรับนาฬิกาในบางประเทศ */
export const atLocal = (day: LocalDay, minutes: number, timezone = phoneTimezone()): IsoUtc | null => localToUtc(`${day}T${clock(minutes)}:00`, timezone)?.utc ?? null;

/** ลบแล้วเลิกทำได้จากแถบด้านล่าง ค่าถูกลบถาวรเมื่อครบ 30 วัน */
export async function removeEntry(record: Pick<HealthRecord, 'dataType' | 'id'>): Promise<void> {
  await deleteEntry(record.dataType as DataType, record.id);
  showSnack(t('entry.deleted'), { text: t('common.undo'), run: () => undoDelete(record.dataType as DataType, record.id) });
}

