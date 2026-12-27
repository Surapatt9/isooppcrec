import { baseline, zScore } from '@/analytics/baseline';
import { bmi, fatMass, leanMass } from '@/analytics/bodyMetrics';
import { activityScore, healthScore } from '@/analytics/healthScore';
import { combine, recoveryLevel, recoveryScore } from '@/analytics/recoveryScore';
import { sleepScore } from '@/analytics/sleepScore';
import { compare } from '@/analytics/trends';

// ตัวอย่างชุดเดียวกับ docs/SYSTEM_ARCHITECTURE.md หัวข้อ 7
const nights = Array(14).fill(180);

describe('คะแนนการนอน', () => {
  test('ตัวอย่างในเอกสารได้ 85', () => {
    // หลับ 7 ชม. จากเป้า 8, ประสิทธิภาพ 88%, กึ่งกลางการนอนคลาด 30 นาที
    const score = sleepScore({ asleepMinutes: 420, awakeMinutes: 420 / 0.88 - 420, midpoint: 210 }, 480, nights)!;
    expect(score.parts.map((p) => Number(p.points.toFixed(2)))).toEqual([43.75, 22.5, 18.75]);
    expect(score).toMatchObject({ value: 85, complete: true });
  });
  test('ไม่ถึง 7 คืน ตัดความสม่ำเสมอออกและเทียบเป็นร้อย', () => {
    const score = sleepScore({ asleepMinutes: 480, awakeMinutes: 0, midpoint: 210 }, 480, [180, 180])!;
    expect(score.parts.map((p) => p.key)).toEqual(['duration', 'efficiency']);
    expect(score).toMatchObject({ value: 100, complete: false });
  });
  test('นอนเกินเป้าไม่ได้เกินเต็ม และไม่มีเวลาหลับก็ไม่มีคะแนน', () => {
    expect(sleepScore({ asleepMinutes: 720, awakeMinutes: 0, midpoint: 180 }, 480, nights)!.value).toBe(100);
    expect(sleepScore({ asleepMinutes: 0, awakeMinutes: 0, midpoint: 180 }, 480, nights)).toBeNull();
  });
});

describe('คะแนนการฟื้นตัว', () => {
  test('ตัวอย่างในเอกสารได้ 66 ระดับปานกลาง', () => {
    const score = combine({ hrv: 60, resting_heart_rate: 70, sleep: 85, load: 30 })!;
    expect(score.parts.map((p) => p.points)).toEqual([24, 17.5, 21.25, 3]);
    expect(score.value).toBe(66);
    expect(recoveryLevel(score.value)).toBe('moderate');
  });
  test('คิดจากประวัติจริง: HRV สูงกว่าปกติดันคะแนนขึ้น ชีพจรพักสูงกว่าปกติดึงลง', () => {
    const history = Array.from({ length: 28 }, (_, i) => 50 + (i % 5) - 2);
    const at = (hrv: number, rest: number) =>
      recoveryScore({
        sleepScore: 80, load: null,
        hrv: { method: 'rmssd', historyMethod: 'rmssd', today: hrv, history },
        restingHeartRate: { today: rest, history: history.map((x) => x + 6) },
      })!.value;
    expect(at(54, 56)).toBeGreaterThan(at(50, 56));
    expect(at(50, 60)).toBeLessThan(at(50, 56));
  });
  test('ขาดการนอน หรือขาดทั้ง HRV และชีพจรพัก จะไม่มีคะแนน', () => {
    expect(combine({ hrv: 60, resting_heart_rate: 70, sleep: null, load: 30 })).toBeNull();
    expect(combine({ hrv: null, resting_heart_rate: null, sleep: 85, load: 30 })).toBeNull();
  });
  test('ขาดบางส่วนปรับน้ำหนักและบอกว่าไม่ครบ', () => {
    expect(combine({ hrv: null, resting_heart_rate: 70, sleep: 85, load: null })).toMatchObject({ value: 78, complete: false });
  });
  test('ยังไม่ครบ 14 คืนไม่มีค่าปกติ', () => {
    expect(baseline(Array(13).fill(50))).toBeNull();
    expect(baseline([...Array(14)].map((_, i) => 48 + (i % 3)))?.nights).toBe(14);
    expect(zScore(50, { mean: 50, sd: 0, nights: 20, low: 50, high: 50 })).toBeNull();
  });
  test('ระดับ', () => {
    expect([67, 66, 34, 33].map(recoveryLevel)).toEqual(['ready', 'moderate', 'moderate', 'rest']);
  });
});

test('Health Score ตัวอย่างในเอกสารได้ 74 และขาดข้อใดข้อหนึ่งจะไม่มีคะแนน', () => {
  expect(healthScore(85, 66, 70)?.value).toBe(74);
  expect(healthScore(85, null, 70)).toBeNull();
  expect(activityScore(7012, 10_000)).toBe(70);
  expect(activityScore(14_000, 10_000)).toBe(100);
});

test('ร่างกาย', () => {
  expect(bmi(64.2, 168)).toBeCloseTo(22.7, 1);
  expect(fatMass(64.2, 24.1)).toBeCloseTo(15.5, 1);
  expect(leanMass(64.2, 24.1)).toBeCloseTo(48.7, 1);
});

test('เทียบสองช่วงเมื่อแต่ละช่วงมีข้อมูลพอเท่านั้น', () => {
  const days = (n: number, value: number) => Array.from({ length: n }, (_, i) => ({ day: `d${i}`, value }));
  expect(compare(days(7, 60), days(7, 55), 7).difference).toBe(5);
  expect(compare(days(7, 60), days(1, 55), 7).difference).toBeNull();
  expect(compare([], days(7, 55), 7)).toMatchObject({ now: null, difference: null });
});
