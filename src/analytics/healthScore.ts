// ค่าเฉลี่ยของการนอน การฟื้นตัว และกิจกรรม ขาดข้อใดข้อหนึ่งจะไม่คืนคะแนน
import type { Score } from './sleepScore';

export const HEALTH_FORMULA = 'health-1';

/** ร้อยละของเป้าหมายก้าว ไม่เกิน 100 */
export const activityScore = (steps: number, goal: number): number => Math.min(100, Math.round((steps / goal) * 100));

export function healthScore(sleep: number | null, recovery: number | null, activity: number | null): Score | null {
  if (sleep === null || recovery === null || activity === null) return null;
  const parts = [
    { key: 'sleep', points: sleep, max: 100 },
    { key: 'recovery', points: recovery, max: 100 },
    { key: 'activity', points: activity, max: 100 },
  ];
  return { value: Math.round((sleep + recovery + activity) / 3), parts, complete: true };
}
