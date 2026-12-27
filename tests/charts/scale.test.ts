import { niceScale, yOf } from '@/charts/paths';

describe('แกนของกราฟ', () => {
  it.each([[0, 7.2, true], [58, 74, false], [36.4, 36.9, false], [95, 95, false], [0, 12500, true], [70, 180, false]] as const)('%s ถึง %s ครอบทุกค่าและเส้นห่างเท่ากัน', (min, max, fromZero) => {
    const { lo, hi, ticks } = niceScale(min, max, fromZero);
    expect(lo).toBeLessThanOrEqual(min);
    expect(hi).toBeGreaterThanOrEqual(max);
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    const gaps = ticks.slice(1).map((v, i) => Number((v - ticks[i]!).toFixed(6)));
    expect(new Set(gaps).size).toBe(1);
  });

  it('ค่ามากอยู่สูงกว่า และค่านอกช่วงไม่ล้นกรอบ', () => {
    const scale = niceScale(0, 100, true);
    expect(yOf(100, scale, 200)).toBeLessThan(yOf(10, scale, 200));
    expect(yOf(-50, scale, 200)).toBe(200);
  });
});
