import { averageByPeriod, customPeriods, lastPeriods, monthStart, periodsBefore } from '@/analytics/periods';

describe('ช่วงเวลาในหน้าประวัติ', () => {
  it('เดือนเลื่อนข้ามปีได้ทั้งสองทาง', () => {
    expect([monthStart('2026-01-31', -1), monthStart('2026-12-05', 1), monthStart('2024-02-29')]).toEqual(['2025-12-01', '2027-01-01', '2024-02-01']);
  });

  it('เดือน ไตรมาส และปีจบวันสุดท้ายจริงของช่วง รวมปีอธิกสุรทิน', () => {
    expect(lastPeriods('month', '2024-03-15', 2)).toEqual([{ from: '2024-02-01', to: '2024-02-29' }, { from: '2024-03-01', to: '2024-03-31' }]);
    expect(lastPeriods('quarter', '2026-02-10', 2)).toEqual([{ from: '2025-10-01', to: '2025-12-31' }, { from: '2026-01-01', to: '2026-03-31' }]);
    expect(lastPeriods('year', '2026-07-01', 1)).toEqual([{ from: '2026-01-01', to: '2026-12-31' }]);
  });

  it.each(['day', 'week', 'month', 'quarter', 'year'] as const)('ช่วงก่อนหน้าแบบ %s ไม่ทับช่วงปัจจุบัน', (grain) => {
    const now = lastPeriods(grain, '2026-12-26', 4);
    const before = periodsBefore(grain, now);
    expect(before).toHaveLength(now.length);
    expect(before.at(-1)!.to < now[0]!.from).toBe(true);
  });

  it('ช่วงที่กำหนดเองยาวเกิน 62 วันรวมเป็นสัปดาห์และไม่เลยวันสิ้นสุด', () => {
    expect(customPeriods('2026-01-01', '2026-03-03')).toHaveLength(62);
    const long = customPeriods('2026-01-01', '2026-03-10');
    expect(long).toHaveLength(10);
    expect(long.at(-1)!.to).toBe('2026-03-10');
  });

  it('ช่วงที่ไม่มีข้อมูลได้ null ไม่ใช่ 0', () => {
    const values = [{ day: '2026-12-25', value: 80 }, { day: '2026-12-26', value: 90 }];
    expect(averageByPeriod(lastPeriods('week', '2026-12-26', 2), values).map((p) => [p.value, p.days])).toEqual([[null, 0], [85, 2]]);
  });
});
