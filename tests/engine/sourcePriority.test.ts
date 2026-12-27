import { summarizeDay, summarizeDays } from '@/engine/dailySummary';
import type { HealthRecord, SourcePlatform } from '@/engine/record';
import { fromMainSource, withoutRepeatedSessions } from '@/engine/sourcePriority';

const record = (sourcePlatform: SourcePlatform, value: number | null, time: string, more: Partial<HealthRecord> = {}): HealthRecord =>
  ({
    id: `${sourcePlatform}-${time}`, dataType: 'steps', value, unit: 'count', timezone: 'Asia/Bangkok', validationStatus: 'valid',
    measuredAt: `2026-12-26T${time}:00.000Z`, measuredEndAt: null, origin: 'device', sourcePlatform, deviceId: null, sourceApp: null, details: {}, ...more,
  }) as HealthRecord;

const loop = [record('majdomo_loop', 3000, '02:00'), record('majdomo_loop', 4012, '08:00')];
const phone = [record('apple_health', 2800, '02:00', { origin: 'platform' }), record('apple_health', 3900, '08:00', { origin: 'platform' })];

test('ก้าวจากสองแหล่งไม่ถูกบวกกัน', () => {
  expect(summarizeDay('2026-12-26', [...loop, ...phone])?.value).toBe(7012);
  expect(summarizeDay('2026-12-26', [...loop, ...phone], { steps: ['apple_health'] })?.value).toBe(6700);
});

test('แหล่งหลักไม่มีข้อมูลในวันนั้น ใช้แหล่งถัดไปแทน ไม่เติมค่าผสม', () => {
  expect(summarizeDay('2026-12-26', phone)).toMatchObject({ value: 6700, sourcePlatform: 'apple_health' });
  expect(fromMainSource([])).toEqual([]);
});

test('วันที่ไม่มีข้อมูลไม่มีในผลลัพธ์ และค่าน่าสงสัยไม่ถูกนำมาคิด', () => {
  expect(summarizeDays([])).toEqual([]);
  expect(summarizeDay('2026-12-26', [record('majdomo_loop', 150_000, '02:00', { validationStatus: 'suspect' })])).toBeNull();
});

test('ออกกำลังกายครั้งเดียวจากสองแหล่งนับครั้งเดียว แต่คนละเวลานับทั้งคู่', () => {
  const workout = (platform: SourcePlatform, from: string, to: string) =>
    record(platform, null, from, { dataType: 'workout', measuredEndAt: `2026-12-26T${to}:00.000Z` }) as HealthRecord<'workout'>;
  const kept = withoutRepeatedSessions([
    workout('apple_health', '10:02', '10:48'),
    workout('majdomo_loop', '10:00', '10:50'),
    workout('manual', '13:00', '13:30'),
  ]);
  expect(kept.map((r) => r.sourcePlatform)).toEqual(['majdomo_loop', 'manual']);
});

test('HRV คนละวิธีวัดไม่ถูกเฉลี่ยรวมกัน', () => {
  const hrv = (method: string, value: number, time: string) =>
    record('majdomo_loop', value, time, { dataType: 'hrv', unit: 'ms', details: { method } as never });
  const day = summarizeDay('2026-12-26', [hrv('rmssd', 50, '01:00'), hrv('rmssd', 54, '02:00'), hrv('sdnn', 120, '03:00')]);
  expect(day).toMatchObject({ value: 52, count: 2 });
});
