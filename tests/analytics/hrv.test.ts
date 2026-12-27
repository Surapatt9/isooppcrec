import { MixedHrvMethodsError, rmssd, sameMethod } from '@/analytics/hrv';
import { recoveryScore } from '@/analytics/recoveryScore';

test('RMSSD จากช่วงห่างการเต้น', () => {
  // สลับ 800 กับ 850 ms ทุกครั้งต่างกัน 50 ms
  expect(rmssd(Array.from({ length: 60 }, (_, i) => (i % 2 ? 850 : 800)))).toBeCloseTo(50);
});

test('ข้อมูลน้อยหรือรบกวนมากไม่คืนตัวเลข', () => {
  expect(rmssd([800, 810, 805])).toBeNull();
  expect(rmssd(Array.from({ length: 60 }, (_, i) => (i % 2 ? 1500 : 700)))).toBeNull();
});

test('จังหวะที่อ่านพลาดไม่ทำให้ค่าพุ่ง', () => {
  const clean = Array.from({ length: 200 }, (_, i) => (i % 2 ? 820 : 800));
  const noisy: number[] = [...clean];
  noisy[50] = 1700;
  expect(rmssd(noisy)).toBeCloseTo(rmssd(clean)!, 0);
});

test('SDNN กับ RMSSD ปนกันไม่ได้', () => {
  expect(sameMethod([{ method: 'rmssd', value: 50 }, { method: 'rmssd', value: 52 }])).toBe('rmssd');
  expect(() => sameMethod([{ method: 'rmssd', value: 50 }, { method: 'sdnn', value: 90 }])).toThrow(MixedHrvMethodsError);
  expect(() =>
    recoveryScore({
      sleepScore: 80, restingHeartRate: null, load: null,
      hrv: { method: 'rmssd', historyMethod: 'sdnn', today: 50, history: Array(20).fill(90) },
    }),
  ).toThrow('HRV methods differ');
});
