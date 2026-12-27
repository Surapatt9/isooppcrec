import { normalize, type Normalized } from '@/engine/normalize';
import type { Draft } from '@/engine/record';
import { validate } from '@/engine/validate';

import { manualDraft } from '../support/app';

const NOW = Date.parse('2026-12-26T12:00:00.000Z');
const AT = '2026-12-26T11:00:00.000Z';
const check = (draft: Draft) => validate(normalize(draft) as Normalized, NOW);
const fromLoop = (draft: Draft): Draft => ({ ...draft, origin: 'device', deviceId: 'd1', sourcePlatform: 'majdomo_loop', connectionMethod: 'ble_sdk' });
const reason = (draft: Draft) => {
  const v = check(draft);
  return v.ok ? v.status : v.reason;
};
const hr = (value: number | null, at = AT) => ({ ...manualDraft('heart_rate', value, 'bpm', at), details: { context: 'unknown' as const } });

describe('ค่าที่หมายถึงไม่มีข้อมูล', () => {
  test('0 และ 255 ตามที่แหล่งกำหนดถูกตัดทิ้ง ไม่กลายเป็นค่าจริง', () => {
    expect(reason(fromLoop({ ...hr(0), noDataValues: [0, 255] }))).toBe('no_data');
    expect(reason(fromLoop({ ...hr(255), noDataValues: [0, 255] }))).toBe('no_data');
    expect(reason(hr(null))).toBe('missing_value');
    expect(reason(hr(NaN))).toBe('missing_value');
  });
});

describe('ช่วงค่า', () => {
  test('ค่าที่เป็นไปไม่ได้ถูกปฏิเสธ ค่าผิดปกติมากเก็บไว้แต่ไม่นำไปคำนวณ', () => {
    expect(reason(hr(300))).toBe('out_of_range');
    expect(reason(hr(240))).toBe('suspect');
    expect(reason(hr(72))).toBe('valid');
    expect(reason(manualDraft('spo2', 101, '%', AT))).toBe('out_of_range');
    expect(reason(manualDraft('weight', 64.2, 'kg', AT))).toBe('valid');
  });

  test('ความดันตัวบนต้องมากกว่าตัวล่าง', () => {
    const bp = (systolic: number, diastolic: number) =>
      ({ ...manualDraft('blood_pressure', null, 'mmHg', AT), details: { systolic, diastolic, method: 'cuff' as const } }) as Draft;
    expect(reason(bp(118, 76))).toBe('valid');
    expect(reason(bp(76, 118))).toBe('inconsistent');
    expect(reason(bp(400, 76))).toBe('out_of_range');
  });
});

describe('เวลาที่เป็นไปไม่ได้', () => {
  test('อนาคต นาฬิกาเครื่องยังไม่ตั้ง และจบก่อนเริ่ม', () => {
    expect(reason(hr(72, '2026-12-26T12:04:00.000Z'))).toBe('valid');
    expect(reason(hr(72, '2026-12-26T13:00:00.000Z'))).toBe('in_the_future');
    expect(reason(hr(72, '2000-01-01T00:00:00.000Z'))).toBe('clock_not_set');
    const sleep = (end: string) =>
      ({
        ...manualDraft('sleep_session', null, 'min', '2026-12-25T16:00:00.000Z'),
        end: { utc: end },
        details: { asleep_minutes: null, awake_minutes: null, has_stages: false, source_quality_score: null },
      }) as Draft;
    expect(reason(sleep('2026-12-26T00:00:00.000Z'))).toBe('valid');
    expect(reason(sleep('2026-12-25T15:00:00.000Z'))).toBe('bad_time');
    expect(reason(sleep('2026-12-26T09:00:00.000Z'))).toBe('suspect');
  });

  test('ระยะการนอนที่ทับกันถูกปฏิเสธ', () => {
    const draft = {
      ...manualDraft('sleep_session', null, 'min', '2026-12-25T16:00:00.000Z'),
      end: { utc: '2026-12-26T00:00:00.000Z' },
      details: { asleep_minutes: 420, awake_minutes: 60, has_stages: true, source_quality_score: null },
      stages: [
        { stage: 'light', start: { utc: '2026-12-25T16:00:00.000Z' }, end: { utc: '2026-12-25T18:00:00.000Z' } },
        { stage: 'deep', start: { utc: '2026-12-25T17:00:00.000Z' }, end: { utc: '2026-12-25T19:00:00.000Z' } },
      ],
    } as Draft;
    expect(reason(draft)).toBe('inconsistent');
  });
});

describe('แหล่งที่ไม่มีทางเป็นจริง', () => {
  const glucose = { ...manualDraft('blood_glucose', 98, 'mg/dL', AT), details: { meal_context: 'fasting', specimen: 'capillary_blood' } } as Draft;
  test('น้ำตาลจาก LOOP และน้ำตาลที่คำนวณ', () => {
    expect(reason(glucose)).toBe('valid');
    expect(reason(fromLoop(glucose))).toBe('source_not_allowed');
    expect(reason({ ...glucose, origin: 'computed', derivedFrom: ['x'] })).toBe('source_not_allowed');
  });
  test('ECG ที่กรอกหรือสร้างเอง', () => {
    const ecg = {
      ...manualDraft('ecg', null, 'uV', AT),
      details: { sample_rate_hz: 250, lead: 'I', duration_seconds: 30, samples_uv: [1, 2], avg_hr_bpm: 60, source_classification: null },
    } as Draft;
    expect(reason(ecg)).toBe('source_not_allowed');
    expect(reason({ ...ecg, origin: 'computed', derivedFrom: ['x'] })).toBe('source_not_allowed');
    expect(reason(fromLoop(ecg))).toBe('valid');
  });
  test('ข้อมูลจำลอง ค่าจากอุปกรณ์ที่ไม่บอกเครื่อง และค่าที่คำนวณแต่ไม่บอกต้นทาง', () => {
    expect(reason({ ...hr(72), origin: 'simulated' })).toBe('source_not_allowed');
    expect(reason({ ...hr(72), origin: 'device', sourcePlatform: 'majdomo_loop' })).toBe('missing_origin');
    expect(reason({ ...hr(72), origin: 'computed' })).toBe('missing_origin');
  });
});
