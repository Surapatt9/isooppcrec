// ตรวจค่าก่อนบันทึก: ตัดค่าที่หมายถึงไม่มีข้อมูล ค่าที่เป็นไปไม่ได้ และเวลาที่ผิด
// ค่าที่เป็นไปได้แต่ผิดปกติมากจะเก็บไว้ให้ดู โดยไม่นำไปคำนวณ (suspect)
import type { Normalized } from './normalize';
import type { DataQuality, DataType, Details, ValidationStatus } from './record';
import { minutesBetween } from './time';

export type Rejection =
  | 'no_data' // แหล่งส่งค่าที่แปลว่าไม่มีข้อมูล เช่น 0 หรือ 255
  | 'missing_value'
  | 'out_of_range'
  | 'bad_time'
  | 'in_the_future'
  | 'clock_not_set' // นาฬิกาเครื่องยังไม่ได้ตั้ง เช่น ปี 2000
  | 'unknown_unit'
  | 'unknown_timezone'
  | 'source_not_allowed' // เช่น น้ำตาลจาก LOOP หรือ ECG ที่ไม่ได้มาจากเครื่องวัด
  | 'missing_origin'
  | 'inconsistent' // เช่น ความดันตัวบนไม่มากกว่าตัวล่าง
  | 'erased_by_user';

export type Verdict = { ok: true; status: ValidationStatus; quality: DataQuality } | { ok: false; reason: Rejection };

/** possible = ฐานข้อมูลรับได้, usual = นำไปคำนวณและรับจากแบบฟอร์มได้ */
interface Limits {
  possible: readonly [number, number];
  usual: readonly [number, number];
}

export const LIMITS: Partial<Record<DataType, Limits>> = {
  heart_rate: { possible: [20, 250], usual: [30, 220] },
  resting_heart_rate: { possible: [20, 250], usual: [30, 120] },
  hrv: { possible: [0, 500], usual: [3, 300] },
  steps: { possible: [0, 200_000], usual: [0, 100_000] },
  distance: { possible: [0, 500_000], usual: [0, 200_000] },
  active_calories: { possible: [0, 20_000], usual: [0, 10_000] },
  total_calories: { possible: [0, 25_000], usual: [0, 15_000] },
  active_minutes: { possible: [0, 1440], usual: [0, 1440] },
  spo2: { possible: [50, 100], usual: [70, 100] },
  weight: { possible: [1, 600], usual: [20, 300] },
  height: { possible: [50, 260], usual: [80, 250] },
  body_fat: { possible: [1, 80], usual: [3, 60] },
  bmi: { possible: [5, 150], usual: [10, 80] },
  muscle_mass: { possible: [1, 300], usual: [5, 150] },
  fat_mass: { possible: [0.1, 400], usual: [1, 200] },
  lean_mass: { possible: [1, 400], usual: [10, 200] },
  stress_vendor_score: { possible: [0, 1000], usual: [0, 1000] },
  skin_temperature: { possible: [5, 50], usual: [20, 42] },
  body_temperature: { possible: [25, 45], usual: [34, 42] },
  respiratory_rate: { possible: [2, 80], usual: [6, 40] },
  recovery_score: { possible: [0, 100], usual: [0, 100] },
  sleep_score: { possible: [0, 100], usual: [0, 100] },
  health_score: { possible: [0, 100], usual: [0, 100] },
};

/** น้ำตาลเก็บตามหน่วยเดิม จึงมีช่วงของแต่ละหน่วย ช่วงปกติคือช่วงที่เครื่องตรวจปลายนิ้วทั่วไปอ่านได้ */
export const GLUCOSE_LIMITS: Record<'mg/dL' | 'mmol/L', Limits> = {
  'mg/dL': { possible: [5, 1500], usual: [20, 600] },
  'mmol/L': { possible: [0.3, 83], usual: [1.1, 33.3] },
};
export const PRESSURE_LIMITS = { systolic: [60, 260], diastolic: [30, 160] } as const;

const DAY_MINUTES = 24 * 60;
/** นาฬิกาของมือถือกับอุปกรณ์ต่างกันได้เล็กน้อย */
const CLOCK_TOLERANCE = 5 * 60_000;
/** ก่อนวันนี้ยังไม่มีอุปกรณ์ในระบบ เครื่องที่นาฬิกาถูกล้างมักรายงานปี 1970 หรือ 2000 */
const EARLIEST = Date.parse('2005-01-01T00:00:00.000Z');

const inside = (x: number, [low, high]: readonly [number, number]) => x >= low && x <= high;
const reject = (reason: Rejection): Verdict => ({ ok: false, reason });

export function limitsFor(dataType: DataType, unit: string): Limits | undefined {
  return dataType === 'blood_glucose' ? GLUCOSE_LIMITS[unit as 'mg/dL'] : LIMITS[dataType];
}

function allowedSource({ draft }: Normalized): Rejection | null {
  if (draft.origin === 'simulated') return 'source_not_allowed';
  if (draft.origin === 'device' && !draft.deviceId) return 'missing_origin';
  if (draft.origin === 'computed' && !draft.derivedFrom?.length) return 'missing_origin';
  if (draft.dataType === 'blood_glucose' && (draft.sourcePlatform === 'majdomo_loop' || draft.origin === 'computed')) return 'source_not_allowed';
  if (draft.dataType === 'ecg' && draft.origin !== 'device' && draft.origin !== 'platform') return 'source_not_allowed';
  const isScore = ['recovery_score', 'sleep_score', 'health_score'].includes(draft.dataType);
  if (isScore && (draft.sourcePlatform !== 'loop_health' || draft.origin !== 'computed')) return 'source_not_allowed';
  return null;
}

function checkTime(n: Normalized, now: number): Rejection | null {
  const start = Date.parse(n.measuredAt);
  const end = n.measuredEndAt ? Date.parse(n.measuredEndAt) : start;
  if (start < EARLIEST) return 'clock_not_set';
  if (Math.max(start, end) > now + CLOCK_TOLERANCE) return 'in_the_future';
  if (end < start) return 'bad_time';
  return null;
}

/** ค่าที่มีหลายส่วนหรือต้องดูช่วงเวลาประกอบ คืน true ถ้าน่าสงสัย */
function checkDetails(n: Normalized): Rejection | boolean {
  const length = n.measuredEndAt ? minutesBetween(n.measuredAt, n.measuredEndAt) : null;
  switch (n.draft.dataType) {
    case 'hrv': {
      const d = n.draft.details as Details['hrv_records'];
      if (d.method !== 'rr_series') return false;
      if (!d.rr_ms?.length || n.value !== null) return 'missing_value';
      return d.rr_ms.some((ms) => !inside(ms, [200, 3000]));
    }
    case 'sleep_session': {
      const d = n.draft.details as Details['sleep_records'];
      if (length === null || length <= 0 || length > DAY_MINUTES) return 'bad_time';
      if ((d.asleep_minutes ?? 0) + (d.awake_minutes ?? 0) > length + 2) return 'inconsistent';
      if (n.stages.some((s, i) => s.end <= s.start || (i > 0 && s.start < n.stages[i - 1]!.end))) return 'inconsistent';
      return length < 20 || length > 16 * 60;
    }
    case 'workout': {
      const d = n.draft.details as Details['workout_records'];
      if (length === null || length > DAY_MINUTES || !(d.duration_seconds > 0) || !d.sport) return 'bad_time';
      if (d.duration_seconds > length * 60 + 60) return 'inconsistent';
      if ((d.distance_m ?? 0) < 0 || (d.active_calories_kcal ?? 0) < 0) return 'out_of_range';
      if ([d.avg_hr_bpm, d.max_hr_bpm].some((x) => x !== null && !inside(x, [20, 250]))) return 'out_of_range';
      return length > 12 * 60 || (d.distance_m ?? 0) > 300_000 || (d.active_calories_kcal ?? 0) > 10_000;
    }
    case 'blood_pressure': {
      const d = n.draft.details as Details['blood_pressure_records'];
      if (!inside(d.systolic, [50, 300]) || !inside(d.diastolic, [20, 200])) return 'out_of_range';
      if (d.systolic <= d.diastolic) return 'inconsistent';
      return !inside(d.systolic, PRESSURE_LIMITS.systolic) || !inside(d.diastolic, PRESSURE_LIMITS.diastolic);
    }
    case 'ecg': {
      const d = n.draft.details as Details['ecg_records'];
      if (!(d.sample_rate_hz > 0) || !(d.duration_seconds > 0)) return 'missing_value';
      return false;
    }
    default:
      return false;
  }
}

/** ชนิดที่ค่าหลักอยู่ในคอลัมน์เฉพาะ value จึงว่างได้ */
const VALUE_ELSEWHERE = new Set<DataType>(['blood_pressure', 'sleep_session', 'workout', 'ecg']);

export function validate(n: Normalized, now = Date.now()): Verdict {
  const { draft } = n;
  if (draft.value !== null && draft.noDataValues?.includes(draft.value)) return reject('no_data');

  const problem = allowedSource(n) ?? checkTime(n, now);
  if (problem) return reject(problem);

  let suspect = n.ambiguousTime;
  const isRr = draft.dataType === 'hrv' && (draft.details as Details['hrv_records']).method === 'rr_series';
  if (n.value === null) {
    if (!VALUE_ELSEWHERE.has(draft.dataType) && !isRr) return reject('missing_value');
  } else {
    if (!Number.isFinite(n.value)) return reject('missing_value');
    const limits = limitsFor(draft.dataType, n.unit);
    if (limits && !inside(n.value, limits.possible)) return reject('out_of_range');
    suspect ||= !!limits && !inside(n.value, limits.usual);
  }

  const details = checkDetails(n);
  if (typeof details === 'string') return reject(details);
  suspect ||= details;

  if (draft.dataQuality === 'invalid') return { ok: true, status: 'suspect', quality: 'invalid' };
  return { ok: true, status: suspect ? 'suspect' : 'valid', quality: suspect ? 'low' : (draft.dataQuality ?? 'unknown') };
}
