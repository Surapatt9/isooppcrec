// รวมค่ารายวันจากแหล่งหลักแหล่งเดียว วันที่ไม่มีข้อมูลจะไม่มีในผลลัพธ์ ไม่ใช่เลข 0
import type { SourcePriority } from '../db/profile';
import { fromMainSource } from './sourcePriority';
import type { DataType, HealthRecord } from './record';
import { localDay, type IsoUtc, type LocalDay } from './time';

/** ค่าที่บวกกันได้ภายในแหล่งเดียว นอกนั้นใช้ค่าเฉลี่ย */
const SUMMED = new Set<DataType>(['steps', 'distance', 'active_calories', 'total_calories', 'active_minutes']);
/** ใช้ค่าล่าสุดของวัน เพราะเป็นการวัดเป็นครั้ง ๆ */
const LAST = new Set<DataType>(['weight', 'height', 'body_fat', 'muscle_mass', 'recovery_score', 'sleep_score', 'health_score', 'resting_heart_rate']);

export interface DaySummary {
  day: LocalDay;
  /** ยอดรวม ค่าเฉลี่ย หรือค่าล่าสุด ตามชนิดข้อมูล */
  value: number;
  min: number;
  max: number;
  count: number;
  unit: string;
  lastAt: IsoUtc;
  origin: HealthRecord['origin'];
  sourcePlatform: HealthRecord['sourcePlatform'];
}

export const isSummed = (dataType: DataType) => SUMMED.has(dataType);

export function groupByDay<T extends DataType>(records: readonly HealthRecord<T>[]): Map<LocalDay, HealthRecord<T>[]> {
  const days = new Map<LocalDay, HealthRecord<T>[]>();
  for (const record of records) {
    const day = localDay(record.measuredAt, record.timezone);
    const list = days.get(day);
    if (list) list.push(record);
    else days.set(day, [record]);
  }
  return days;
}

export function summarizeDay(day: LocalDay, records: readonly HealthRecord[], priority: SourcePriority = {}): DaySummary | null {
  const main = fromMainSource(records.filter((r) => r.value !== null && r.validationStatus === 'valid'), priority);
  if (!main.length) return null;
  // หน่วยต่างกัน เช่น น้ำตาล mg/dL กับ mmol/L จะไม่นำมาเฉลี่ยรวมกันโดยไม่แปลง ให้ผู้เรียกแปลงก่อน
  if (main.some((r) => r.unit !== main[0]!.unit)) throw new Error('mixed units in one summary');
  const ordered = [...main].sort((a, b) => a.measuredAt.localeCompare(b.measuredAt));
  const values = ordered.map((r) => r.value!);
  const last = ordered.at(-1)!;
  const total = values.reduce((a, b) => a + b, 0);
  const { dataType } = last;
  return {
    day,
    value: SUMMED.has(dataType) ? total : LAST.has(dataType) ? last.value! : total / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    count: values.length,
    unit: last.unit,
    lastAt: last.measuredEndAt ?? last.measuredAt,
    origin: last.origin,
    sourcePlatform: last.sourcePlatform,
  };
}

export function summarizeDays(records: readonly HealthRecord[], priority: SourcePriority = {}): DaySummary[] {
  return [...groupByDay(records)]
    .map(([day, list]) => summarizeDay(day, list, priority))
    .filter((s): s is DaySummary => s !== null)
    .sort((a, b) => a.day.localeCompare(b.day));
}
