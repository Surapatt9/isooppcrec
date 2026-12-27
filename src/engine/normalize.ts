// แปลงเป็นหน่วยกลาง เติมเขตเวลา และเก็บเวลาดิบตามนาฬิกาเครื่องไว้ตรวจย้อนหลัง
import { TYPES, type DataType, type Draft, type SourceMoment, type StageDraft } from './record';
import { isTimezone, localDateTime, localToUtc, phoneTimezone, type IsoUtc, type LocalDateTime } from './time';

const same = (x: number) => x;
const round = (x: number, digits: number) => Number(x.toFixed(digits));

/** หน่วยที่รับได้ของแต่ละหน่วยกลาง หน่วยที่ไม่อยู่ในตารางนี้จะไม่ถูกเดา */
const CONVERSIONS: Record<string, Record<string, (x: number) => number>> = {
  bpm: { bpm: same, 'count/min': same },
  ms: { ms: same, s: (x) => x * 1000 },
  uV: { uV: same, mV: (x) => x * 1000 },
  min: { min: same, s: (x) => x / 60, h: (x) => x * 60 },
  count: { count: same },
  m: { m: same, km: (x) => x * 1000, mi: (x) => x * 1609.344 },
  kcal: { kcal: same, cal: (x) => x / 1000, kJ: (x) => x / 4.184 },
  '%': { '%': same, fraction: (x) => x * 100 },
  mmHg: { mmHg: same, kPa: (x) => x * 7.500616827 },
  'mg/dL': { 'mg/dL': same },
  'mmol/L': { 'mmol/L': same },
  kg: { kg: same, g: (x) => x / 1000, lb: (x) => x * 0.45359237 },
  cm: { cm: same, m: (x) => x * 100, in: (x) => x * 2.54 },
  'kg/m2': { 'kg/m2': same },
  score: { score: same },
  '°C': { '°C': same, '°F': (x) => ((x - 32) * 5) / 9 },
  'breaths/min': { 'breaths/min': same, 'count/min': same },
};

export function toCanonical(dataType: DataType, value: number, unit: string): { value: number; unit: string } | null {
  for (const target of TYPES[dataType].units) {
    const convert = CONVERSIONS[target]?.[unit];
    if (convert) return { value: convert === same ? value : round(convert(value), 4), unit: target };
  }
  return null;
}

/** ใช้ตอนแสดงผลเท่านั้น ค่าที่เก็บไว้ไม่เปลี่ยนหน่วย */
export function glucoseIn(value: number, from: string, to: 'mg/dL' | 'mmol/L'): number {
  if (from === to) return value;
  return to === 'mmol/L' ? round(value / 18.0182, 1) : Math.round(value * 18.0182);
}

export interface ResolvedTime {
  utc: IsoUtc;
  local: LocalDateTime | null;
  ambiguous: boolean;
}

export function resolveMoment(moment: SourceMoment, timezone: string): ResolvedTime | null {
  if ('utc' in moment) {
    const ms = Date.parse(moment.utc);
    if (Number.isNaN(ms) || !/(Z|[+-]\d{2}:?\d{2})$/.test(moment.utc)) return null;
    return { utc: new Date(ms).toISOString(), local: null, ambiguous: false };
  }
  const converted = localToUtc(moment.local, timezone);
  return converted && { utc: converted.utc, local: moment.local, ambiguous: converted.ambiguous };
}

export interface NormalizedStage {
  stage: StageDraft['stage'];
  sourceCode: string | null;
  start: IsoUtc;
  end: IsoUtc;
}

export interface Normalized {
  draft: Draft;
  value: number | null;
  unit: string;
  timezone: string;
  measuredAt: IsoUtc;
  measuredEndAt: IsoUtc | null;
  sourceLocalTime: LocalDateTime | null;
  /** เวลาไม่แน่ชัดเพราะการปรับนาฬิกา ระเบียนจะถูกติดคุณภาพต่ำ */
  ambiguousTime: boolean;
  stages: NormalizedStage[];
}

export type NormalizeFailure = 'unknown_timezone' | 'bad_time' | 'unknown_unit';

export function normalize(draft: Draft): Normalized | NormalizeFailure {
  const timezone = draft.timezone ?? phoneTimezone();
  if (!isTimezone(timezone)) return 'unknown_timezone';

  const at = resolveMoment(draft.at, timezone);
  const end = draft.end ? resolveMoment(draft.end, timezone) : null;
  if (!at || (draft.end && !end)) return 'bad_time';

  const converted = toCanonical(draft.dataType, draft.value ?? 0, draft.unit);
  if (!converted) return 'unknown_unit';

  const stages: NormalizedStage[] = [];
  for (const stage of draft.stages ?? []) {
    const from = resolveMoment(stage.start, timezone);
    const to = resolveMoment(stage.end, timezone);
    if (!from || !to) return 'bad_time';
    stages.push({ stage: stage.stage, sourceCode: stage.sourceCode ?? null, start: from.utc, end: to.utc });
  }

  return {
    draft,
    value: draft.value === null ? null : converted.value,
    unit: converted.unit,
    timezone,
    measuredAt: at.utc,
    measuredEndAt: end?.utc ?? null,
    sourceLocalTime: at.local ?? (draft.origin === 'manual' ? localDateTime(at.utc, timezone) : null),
    ambiguousTime: at.ambiguous || (end?.ambiguous ?? false),
    stages,
  };
}
