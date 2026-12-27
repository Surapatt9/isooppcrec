import { glucoseIn, normalize, toCanonical, type Normalized } from '@/engine/normalize';
import { dayBounds, localDay, localToUtc, nightBounds, zonedParts } from '@/engine/time';

import { manualDraft } from '../support/app';

const ok = (x: ReturnType<typeof normalize>) => {
  if (typeof x === 'string') throw new Error(x);
  return x as Normalized;
};

describe('หน่วย', () => {
  test.each([
    ['weight', 141.5, 'lb', 64.1833, 'kg'],
    ['distance', 5.2, 'km', 5200, 'm'],
    ['body_temperature', 98.6, '°F', 37, '°C'],
    ['spo2', 0.97, 'fraction', 97, '%'],
    ['active_calories', 418.4, 'kJ', 100, 'kcal'],
    ['hrv', 0.052, 's', 52, 'ms'],
  ] as const)('%s %d %s', (type, value, unit, expected, to) => {
    expect(toCanonical(type, value, unit)).toEqual({ value: expected, unit: to });
  });

  test('น้ำตาลเก็บตามหน่วยที่วัด ไม่แปลง', () => {
    expect(toCanonical('blood_glucose', 5.4, 'mmol/L')).toEqual({ value: 5.4, unit: 'mmol/L' });
    expect(toCanonical('blood_glucose', 98, 'mg/dL')).toEqual({ value: 98, unit: 'mg/dL' });
    expect(glucoseIn(98, 'mg/dL', 'mmol/L')).toBe(5.4);
    expect(glucoseIn(5.4, 'mmol/L', 'mg/dL')).toBe(97);
  });

  test('หน่วยที่ไม่รู้จักไม่ถูกเดา', () => {
    expect(toCanonical('weight', 10, 'stone')).toBeNull();
    expect(normalize(manualDraft('weight', 10, 'stone', '2026-12-26T00:15:00.000Z'))).toBe('unknown_unit');
  });
});

describe('เวลาและเขตเวลา', () => {
  test('เวลาจากนาฬิกาเครื่องแปลงเป็น UTC และเก็บเวลาดิบไว้', () => {
    const n = ok(normalize({ ...manualDraft('weight', 64.2, 'kg', ''), at: { local: '2026-12-26T07:15:00' } }));
    expect(n.measuredAt).toBe('2026-12-26T00:15:00.000Z');
    expect(n.sourceLocalTime).toBe('2026-12-26T07:15:00');
    expect(n.timezone).toBe('Asia/Bangkok');
  });

  test('เปลี่ยนเขตเวลาระหว่างวัน: เวลาบนนาฬิกาเดียวกันเป็นคนละเวลาจริง', () => {
    const at = (timezone: string) => ok(normalize({ ...manualDraft('weight', 64, 'kg', ''), at: { local: '2026-12-26T18:00:00' }, timezone })).measuredAt;
    expect(at('Asia/Bangkok')).toBe('2026-12-26T11:00:00.000Z');
    expect(at('Asia/Tokyo')).toBe('2026-12-26T09:00:00.000Z');
  });

  test('เวลาที่เกิดสองครั้งหรือไม่เคยเกิดถูกติดเครื่องหมาย', () => {
    expect(localToUtc('2026-11-01T01:30:00', 'America/New_York')).toEqual({ utc: '2026-11-01T05:30:00.000Z', ambiguous: true });
    expect(localToUtc('2026-03-08T02:30:00', 'America/New_York')?.ambiguous).toBe(true);
    expect(localToUtc('2026-06-01T01:30:00', 'America/New_York')).toEqual({ utc: '2026-06-01T05:30:00.000Z', ambiguous: false });
  });

  test('วันที่ที่ไม่มีจริงและเขตเวลาผิดไม่ผ่าน', () => {
    expect(localToUtc('2026-02-30T10:00:00', 'Asia/Bangkok')).toBeNull();
    expect(localToUtc('2026-02-10T10:00:00', 'Asia/Nowhere')).toBeNull();
    expect(normalize({ ...manualDraft('weight', 64, 'kg', '2026-12-26T00:00:00.000Z'), timezone: 'Mars/Base' })).toBe('unknown_timezone');
    // เวลาที่ไม่บอกเขตเวลาต้องส่งมาแบบ local เท่านั้น
    expect(normalize(manualDraft('weight', 64, 'kg', '2026-12-26T07:00:00'))).toBe('bad_time');
  });

  test('ขอบเขตของวันและคืน', () => {
    expect(dayBounds('2026-12-26', 'Asia/Bangkok')).toEqual({ start: '2026-12-25T17:00:00.000Z', end: '2026-12-26T17:00:00.000Z' });
    expect(nightBounds('2026-12-26', 'Asia/Bangkok')).toEqual({ start: '2026-12-25T11:00:00.000Z', end: '2026-12-26T11:00:00.000Z' });
    expect(localDay('2026-12-25T17:00:00.000Z', 'Asia/Bangkok')).toBe('2026-12-26');
    expect(zonedParts('2026-12-25T17:00:00.000Z', 'Asia/Bangkok').hour).toBe(0);
  });
});
