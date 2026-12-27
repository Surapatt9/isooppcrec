// สถานะของข้อมูลแต่ละชนิดจากสายรัด ค่าเริ่มต้นตรงกับตารางใน DATA_AVAILABILITY
import { readCapabilities, saveCapability, type CapabilityStatus } from '../db/devices';
import type { Db } from '../db/open';
import { toUtc } from '../engine/time';

export type { CapabilityStatus } from '../db/devices';

export const LOOP_TYPES = {
  heart_rate: 'UNKNOWN',
  resting_heart_rate: 'UNKNOWN',
  hrv: 'UNKNOWN',
  spo2: 'UNKNOWN',
  sleep_duration: 'UNKNOWN',
  sleep_stages: 'UNKNOWN',
  steps: 'UNKNOWN',
  distance: 'UNKNOWN',
  calories: 'UNKNOWN',
  activity: 'UNKNOWN',
  workout: 'UNKNOWN',
  stress: 'UNKNOWN',
  skin_temperature: 'UNKNOWN',
  ecg: 'UNKNOWN',
  battery: 'UNKNOWN',
  blood_pressure: 'MANUAL_ENTRY',
} as const satisfies Record<string, CapabilityStatus>;
export type LoopType = keyof typeof LOOP_TYPES;

/** โปรเจกต์ไม่รับค่าเหล่านี้จากสายรัด แม้ SDK จะมีช่องให้ */
export const NEVER_FROM_LOOP = ['blood_glucose', 'uric_acid_lipids'] as const;

export interface Capability {
  type: LoopType | (typeof NEVER_FROM_LOOP)[number];
  status: CapabilityStatus;
}

export async function capabilityList(db: Db, deviceId: string | null): Promise<Capability[]> {
  const stored = new Map(deviceId ? (await readCapabilities(db, deviceId)).map((c) => [c.capability, c.status]) : []);
  return [
    ...(Object.keys(LOOP_TYPES) as LoopType[]).map((type) => ({ type, status: stored.get(type) ?? LOOP_TYPES[type] })),
    ...NEVER_FROM_LOOP.map((type) => ({ type, status: 'NOT_SUPPORTED' as const })),
  ];
}

export const confirmedCount = (list: readonly Capability[]): number => list.filter((c) => c.status === 'CONFIRMED').length;

/** เปลี่ยนสถานะได้เมื่อมีหลักฐานจากเครื่องจริงเท่านั้น เช่น ชื่อไฟล์ผลทดสอบใน tests/device-reports */
export async function recordEvidence(
  db: Db,
  deviceId: string,
  change: { type: LoopType; status: 'CONFIRMED' | 'PARTIALLY_SUPPORTED' | 'NOT_SUPPORTED'; firmwareVersion: string; evidence: string },
): Promise<void> {
  if (!change.evidence.trim() || !change.firmwareVersion.trim()) throw new Error('evidence_required');
  await saveCapability(db, deviceId, {
    capability: change.type, status: change.status, firmwareVersion: change.firmwareVersion, evidence: change.evidence, verifiedAt: toUtc(Date.now()),
  });
}
