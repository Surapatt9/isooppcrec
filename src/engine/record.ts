// รูปแบบระเบียนกลางที่ข้อมูลสุขภาพทุกแหล่งต้องแปลงมาเป็นแบบนี้ก่อนบันทึก
// ชื่อช่องตรงกับ private.record_template ใน docs/DATABASE_SCHEMA.md
import type { IsoUtc, LocalDateTime } from './time';

export const ORIGINS = ['device', 'platform', 'manual', 'computed', 'simulated'] as const;
export type Origin = (typeof ORIGINS)[number];

// loop_health คือค่าที่แอปนี้คำนวณ เป็นชื่อเดิมก่อนเปลี่ยนเป็น isoop ซึ่งอยู่ในฐานข้อมูลและ SQL แล้ว
export const SOURCE_PLATFORMS = ['majdomo_loop', 'apple_health', 'health_connect', 'manual', 'loop_health'] as const;
export type SourcePlatform = (typeof SOURCE_PLATFORMS)[number];

export const CONNECTION_METHODS = ['ble_sdk', 'ble_gatt', 'healthkit', 'health_connect', 'manual', 'internal'] as const;
export type ConnectionMethod = (typeof CONNECTION_METHODS)[number];

export type DataQuality = 'good' | 'low' | 'invalid' | 'unknown';
export type ValidationStatus = 'pending' | 'valid' | 'suspect' | 'rejected';
export type SyncStatus = 'local_only' | 'pending' | 'synced' | 'failed';
export type HrvMethod = 'sdnn' | 'rmssd' | 'rr_series' | 'vendor_unspecified';
export type SleepStage = 'in_bed' | 'awake' | 'light' | 'deep' | 'rem' | 'asleep_unspecified';

/** ช่องเฉพาะของแต่ละตาราง ใช้ชื่อคอลัมน์ตรงกับฐานข้อมูล */
export interface Details {
  heart_rate_records: { context: 'rest' | 'active' | 'sleep' | 'unknown' };
  hrv_records: { method: HrvMethod; window_seconds: number | null; rr_ms: number[] | null };
  ecg_records: {
    sample_rate_hz: number;
    lead: string;
    duration_seconds: number;
    samples_uv: number[] | null;
    avg_hr_bpm: number | null;
    source_classification: string | null;
  };
  sleep_records: {
    asleep_minutes: number | null;
    awake_minutes: number | null;
    has_stages: boolean;
    source_quality_score: number | null;
  };
  activity_records: Record<string, never>;
  workout_records: {
    sport: string;
    duration_seconds: number;
    distance_m: number | null;
    active_calories_kcal: number | null;
    avg_hr_bpm: number | null;
    max_hr_bpm: number | null;
    has_route: boolean;
  };
  spo2_records: Record<string, never>;
  blood_pressure_records: { systolic: number; diastolic: number; method: 'cuff' | 'cuffless_estimate' | 'unknown' };
  blood_glucose_records: {
    meal_context: MealContext;
    specimen: 'capillary_blood' | 'interstitial_fluid' | 'venous_blood' | 'unknown';
  };
  body_metrics: Record<string, never>;
  other_vital_records: { scale_note: string | null };
  recovery_records: ScoreDetails;
  score_records: ScoreDetails;
}

export interface ScoreDetails {
  formula_version: string;
  contributors: Record<string, unknown>;
  inputs_complete: boolean;
}

export type MealContext = 'fasting' | 'before_meal' | 'after_meal' | 'bedtime' | 'unknown';

/** น้ำตาลก่อนและหลังอาหารเทียบกันตรง ๆ ไม่ได้ จึงไม่นำมาเฉลี่ยรวมกันในทุกหน้าและทุกไฟล์ */
export const MEAL_GROUPS = ['before', 'after', 'other'] as const;
export type MealGroup = (typeof MEAL_GROUPS)[number];
export const mealGroup = (meal: MealContext): MealGroup =>
  meal === 'fasting' || meal === 'before_meal' ? 'before' : meal === 'after_meal' ? 'after' : 'other';

export type RecordTable = keyof Details;

interface TypeInfo {
  table: RecordTable;
  /** หน่วยที่เก็บ น้ำตาลมีสองหน่วยเพราะเก็บตามหน่วยเดิมที่วัด */
  units: readonly string[];
}

const type = <T extends RecordTable>(table: T, ...units: string[]) => ({ table, units });

export const TYPES = {
  heart_rate: type('heart_rate_records', 'bpm'),
  resting_heart_rate: type('heart_rate_records', 'bpm'),
  hrv: type('hrv_records', 'ms'),
  ecg: type('ecg_records', 'uV'),
  sleep_session: type('sleep_records', 'min'),
  steps: type('activity_records', 'count'),
  distance: type('activity_records', 'm'),
  active_calories: type('activity_records', 'kcal'),
  total_calories: type('activity_records', 'kcal'),
  active_minutes: type('activity_records', 'min'),
  workout: type('workout_records', 'min'),
  spo2: type('spo2_records', '%'),
  blood_pressure: type('blood_pressure_records', 'mmHg'),
  blood_glucose: type('blood_glucose_records', 'mg/dL', 'mmol/L'),
  weight: type('body_metrics', 'kg'),
  height: type('body_metrics', 'cm'),
  body_fat: type('body_metrics', '%'),
  bmi: type('body_metrics', 'kg/m2'),
  muscle_mass: type('body_metrics', 'kg'),
  fat_mass: type('body_metrics', 'kg'),
  lean_mass: type('body_metrics', 'kg'),
  stress_vendor_score: type('other_vital_records', 'score'),
  skin_temperature: type('other_vital_records', '°C'),
  body_temperature: type('other_vital_records', '°C'),
  respiratory_rate: type('other_vital_records', 'breaths/min'),
  recovery_score: type('recovery_records', 'score'),
  sleep_score: type('score_records', 'score'),
  health_score: type('score_records', 'score'),
} as const satisfies Record<string, TypeInfo>;

export type DataType = keyof typeof TYPES;
export type TableOf<T extends DataType> = (typeof TYPES)[T]['table'];

export const RECORD_TABLES = [...new Set(Object.values(TYPES).map((t) => t.table))] as RecordTable[];

export const tableOf = (dataType: DataType): RecordTable => TYPES[dataType].table;
export const typesIn = (table: RecordTable): DataType[] =>
  (Object.keys(TYPES) as DataType[]).filter((t) => TYPES[t].table === table);

export interface HealthRecord<T extends DataType = DataType> {
  id: string;
  userId: string;
  deviceId: string | null;
  dataType: T;
  value: number | null;
  unit: string;
  measuredAt: IsoUtc;
  measuredEndAt: IsoUtc | null;
  timezone: string;
  sourceLocalTime: LocalDateTime | null;
  origin: Origin;
  sourcePlatform: SourcePlatform;
  connectionMethod: ConnectionMethod;
  sourceApp: string | null;
  sourceRecordId: string | null;
  sourceVersion: number;
  dedupeKey: string;
  dataQuality: DataQuality;
  validationStatus: ValidationStatus;
  syncStatus: SyncStatus;
  derivedFrom: string[] | null;
  importedAt: IsoUtc;
  createdAt: IsoUtc;
  updatedAt: IsoUtc;
  deletedAt: IsoUtc | null;
  details: Details[TableOf<T>];
}

/** เวลาที่แหล่งข้อมูลส่งมา: เวลาจริงแบบ UTC หรือเวลาตามนาฬิกาเครื่องที่ไม่บอกเขตเวลา */
export type SourceMoment = { utc: IsoUtc } | { local: LocalDateTime };

export interface StageDraft {
  stage: SleepStage;
  start: SourceMoment;
  end: SourceMoment;
  sourceCode?: string;
}

/** ส่วนที่ใช้สร้างกุญแจกันซ้ำ ต่างกันตามแหล่ง (DATABASE_SCHEMA หัวข้อ กันข้อมูลซ้ำ) */
export type DedupeParts =
  | { kind: 'slot'; slot: number }
  | { kind: 'ecg'; crc: string }
  | { kind: 'platform'; sourceRecordId: string }
  | { kind: 'manual'; entryId: string }
  | { kind: 'computed'; day: string; formulaVersion: string };

/** ค่าหนึ่งค่าจากแหล่งใดก็ได้ ก่อนตรวจและแปลงหน่วย */
export interface Draft<T extends DataType = DataType> {
  dataType: T;
  value: number | null;
  unit: string;
  at: SourceMoment;
  end?: SourceMoment;
  timezone?: string;
  origin: Origin;
  sourcePlatform: SourcePlatform;
  connectionMethod: ConnectionMethod;
  deviceId?: string;
  sourceApp?: string;
  sourceRecordId?: string;
  sourceVersion?: number;
  dataQuality?: DataQuality;
  derivedFrom?: string[];
  dedupe: DedupeParts;
  details: Details[TableOf<T>];
  stages?: StageDraft[];
  /** ค่าที่แหล่งนี้ใช้แทนคำว่าไม่มีข้อมูล เช่น 0 หรือ 255 */
  noDataValues?: number[];
}

/** ช่วงระยะการนอนที่พร้อมบันทึก */
export interface StageSegment {
  id: string;
  stage: SleepStage;
  sourceStageCode: string | null;
  startedAt: IsoUtc;
  endedAt: IsoUtc;
}

/** กลุ่มที่ผู้ใช้เห็นในตัวกรองประวัติและหน้าลบข้อมูล */
export const KINDS = {
  heart: ['heart_rate', 'resting_heart_rate'],
  hrv: ['hrv'],
  ecg: ['ecg'],
  sleep: ['sleep_session'],
  activity: ['steps', 'distance', 'active_calories', 'total_calories', 'active_minutes', 'workout'],
  body: ['weight', 'body_fat', 'height', 'bmi', 'muscle_mass', 'fat_mass', 'lean_mass'],
  glucose: ['blood_glucose'],
  pressure: ['blood_pressure'],
  vitals: ['spo2', 'stress_vendor_score', 'skin_temperature', 'body_temperature', 'respiratory_rate'],
  scores: ['sleep_score', 'recovery_score', 'health_score'],
} as const satisfies Record<string, readonly DataType[]>;
export type Kind = keyof typeof KINDS;

export const kindOf = (dataType: DataType): Kind =>
  (Object.keys(KINDS) as Kind[]).find((kind) => (KINDS[kind] as readonly DataType[]).includes(dataType))!;
