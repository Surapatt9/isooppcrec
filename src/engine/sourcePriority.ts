// เลือกแหล่งหลักหนึ่งแหล่งต่อชนิดต่อช่วงเวลา ก้าวจาก LOOP กับจากมือถือจึงไม่ถูกบวกกัน
import type { SourcePriority } from '../db/profile';
import type { DataType, Details, HealthRecord, SourcePlatform } from './record';

export const DEFAULT_ORDER: readonly SourcePlatform[] = ['majdomo_loop', 'apple_health', 'health_connect', 'manual', 'loop_health'];

/** แหล่งเดียวกันแต่คนละเครื่อง คนละแอป หรือ HRV คนละวิธีวัด ก็ไม่นำมารวมกัน */
export const sourceKey = (r: HealthRecord): string =>
  [
    r.sourcePlatform,
    r.deviceId ?? '',
    r.sourceApp ?? '',
    r.dataType === 'hrv' ? (r.details as Details['hrv_records']).method : '',
  ].join('|');

export function orderFor(dataType: DataType, priority: SourcePriority): readonly SourcePlatform[] {
  const chosen = priority[dataType] ?? [];
  return [...chosen, ...DEFAULT_ORDER.filter((platform) => !chosen.includes(platform))];
}

/** คืนเฉพาะระเบียนของแหล่งหลัก ถ้าแหล่งแรกไม่มีข้อมูลในช่วงนี้จะใช้แหล่งถัดไป */
export function fromMainSource<T extends DataType>(records: readonly HealthRecord<T>[], priority: SourcePriority = {}): HealthRecord<T>[] {
  if (!records.length) return [];
  const order = orderFor(records[0]!.dataType, priority);
  const groups = new Map<string, HealthRecord<T>[]>();
  for (const record of records) {
    const key = sourceKey(record);
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return [...groups.values()].sort(
    (a, b) =>
      order.indexOf(a[0]!.sourcePlatform) - order.indexOf(b[0]!.sourcePlatform) ||
      b.length - a.length ||
      sourceKey(a[0]!).localeCompare(sourceKey(b[0]!)),
  )[0]!;
}

const overlap = (a: HealthRecord, b: HealthRecord) => {
  const start = Math.max(Date.parse(a.measuredAt), Date.parse(b.measuredAt));
  const end = Math.min(Date.parse(a.measuredEndAt ?? a.measuredAt), Date.parse(b.measuredEndAt ?? b.measuredAt));
  return Math.max(0, end - start);
};
const length = (r: HealthRecord) => Date.parse(r.measuredEndAt ?? r.measuredAt) - Date.parse(r.measuredAt);

/** การออกกำลังกายครั้งเดียวที่มาจากสองแหล่ง นับครั้งเดียว โดยเก็บของแหล่งที่อยู่ลำดับก่อน */
export function withoutRepeatedSessions<T extends 'workout' | 'sleep_session'>(
  records: readonly HealthRecord<T>[],
  priority: SourcePriority = {},
): HealthRecord<T>[] {
  if (!records.length) return [];
  const order = orderFor(records[0]!.dataType, priority);
  const kept: HealthRecord<T>[] = [];
  const byRank = [...records].sort((a, b) => order.indexOf(a.sourcePlatform) - order.indexOf(b.sourcePlatform) || length(b) - length(a));
  for (const record of byRank) {
    const same = kept.some(
      (other) => sourceKey(other) !== sourceKey(record) && overlap(other, record) > 0.5 * Math.min(length(other), length(record)),
    );
    if (!same) kept.push(record);
  }
  return kept.sort((a, b) => a.measuredAt.localeCompare(b.measuredAt));
}
