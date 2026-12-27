// คะแนนการฟื้นตัว 4 ส่วน ต้องมีการนอน และ HRV หรือชีพจรขณะพักอย่างน้อยหนึ่งอย่าง
import { baseline, zScore } from './baseline';
import type { HrvMethod } from '../engine/record';
import type { Score } from './sleepScore';

export const RECOVERY_FORMULA = 'recovery-1';

export interface RecoveryInput {
  sleepScore: number | null;
  /** ค่าของคืนนี้และประวัติต้องมาจากวิธีวัดและแหล่งเดียวกัน */
  hrv: { method: HrvMethod; today: number; history: readonly number[]; historyMethod: HrvMethod } | null;
  restingHeartRate: { today: number; history: readonly number[] } | null;
  /** นาทีระดับปานกลาง + 2 × นาทีระดับหนัก ของเมื่อวาน */
  load: { yesterday: number; history: readonly number[] } | null;
}

const WEIGHTS = { hrv: 40, resting_heart_rate: 25, sleep: 25, load: 10 } as const;
const clamp = (x: number) => Math.min(100, Math.max(0, x));

function sub(today: number, history: readonly number[], direction: 1 | -1): number | null {
  const base = baseline(history);
  const z = base && zScore(today, base);
  return z === null ? null : clamp(50 + direction * 20 * z);
}

export function recoveryScore(input: RecoveryInput): Score | null {
  const { hrv, restingHeartRate, load } = input;
  if (hrv && hrv.method !== hrv.historyMethod) throw new Error('HRV methods differ between today and history');

  const scores: Record<keyof typeof WEIGHTS, number | null> = {
    hrv: hrv && sub(Math.log(hrv.today), hrv.history.map(Math.log), 1),
    resting_heart_rate: restingHeartRate && sub(restingHeartRate.today, restingHeartRate.history, -1),
    sleep: input.sleepScore,
    load: load && sub(load.yesterday, load.history, -1),
  };
  return combine(scores);
}

/** แยกไว้ให้ทดสอบตัวอย่างในเอกสารได้โดยตรงจากคะแนนย่อย */
export function combine(scores: Record<keyof typeof WEIGHTS, number | null>): Score | null {
  if (scores.sleep === null || (scores.hrv === null && scores.resting_heart_rate === null)) return null;
  const used = (Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).filter((key) => scores[key] !== null);
  const total = used.reduce((sum, key) => sum + WEIGHTS[key], 0);
  const parts = used.map((key) => ({ key, points: (scores[key]! * WEIGHTS[key]) / total, max: (WEIGHTS[key] * 100) / total }));
  return { value: Math.round(parts.reduce((sum, p) => sum + p.points, 0)), parts, complete: used.length === 4 };
}

export type RecoveryLevel = 'ready' | 'moderate' | 'rest';
export const recoveryLevel = (score: number): RecoveryLevel => (score >= 67 ? 'ready' : score >= 34 ? 'moderate' : 'rest');
