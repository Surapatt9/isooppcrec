import '../support/screens';

import { readRecords } from '@/db/healthRecords';
import { database } from '@/db/open';
import { saveBody, saveGlucose, savePressure } from '@/queries/useManualEntry';

import { freshAppWithConsent, freshInstall } from '../support/app';

const at = '2026-12-20T01:30:00.000Z';
const glucose = async () => readRecords(await database(), { types: ['blood_glucose'] });

describe('ค่าที่กรอกเอง', () => {
  beforeEach(freshAppWithConsent);

  it('แก้รายการเดิมแล้วยังมีรายการเดียวและเป็นค่าใหม่', async () => {
    expect(await saveGlucose({ value: 104, unit: 'mg/dL', meal: 'fasting', at })).toBeNull();
    const [first] = await glucose();
    expect(await saveGlucose({ value: 98, unit: 'mg/dL', meal: 'before_meal', at: '2026-12-20T02:00:00.000Z', edited: first })).toBeNull();
    const after = await glucose();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: first!.id, value: 98, origin: 'manual', details: { meal_context: 'before_meal' } });
  });

  it('กรอกสองครั้งด้วยค่าและเวลาเดียวกันเป็นสองรายการ เพราะผู้ใช้ตั้งใจกรอกเอง', async () => {
    for (let i = 0; i < 2; i++) await saveBody({ weightKg: 60, bodyFat: null, at });
    expect(await readRecords(await database(), { types: ['weight'] })).toHaveLength(2);
  });

  it('ไม่รับค่าที่เป็นไปไม่ได้', async () => {
    expect(await savePressure({ systolic: 80, diastolic: 120, at })).not.toBeNull();
    expect(await readRecords(await database(), { types: ['blood_pressure'] })).toHaveLength(0);
  });

  it('ไม่บันทึกเมื่อไม่มีความยินยอม', async () => {
    await freshInstall();
    expect(await saveGlucose({ value: 104, unit: 'mg/dL', meal: 'fasting', at })).toBe('consent');
  });
});
