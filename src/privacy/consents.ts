// จุดเดียวที่ตอบว่าทำสิ่งนี้ได้หรือไม่ ไฟล์ที่เก็บหรือส่งข้อมูลสุขภาพต้องถามที่นี่ทุกครั้ง ไม่จำคำตอบไว้เอง
import { notifyChanged } from '../db/changes';
import { addConsent, consentHistory, latestConsent, type ConsentEntry, type Purpose } from '../db/consents';
import { database, type Db } from '../db/open';
import { CONSENT_VERSIONS } from './consentTexts';

export { PURPOSES, type ConsentEntry, type Purpose } from '../db/consents';

export class ConsentRequiredError extends Error {
  override name = 'ConsentRequiredError';
  constructor(readonly purpose: Purpose) {
    super(`consent required: ${purpose}`);
  }
}

/** ข้อความเปลี่ยนสาระสำคัญเมื่อใด ความยินยอมเดิมใช้ไม่ได้และต้องถามใหม่ */
export async function isAllowed(purpose: Purpose, db?: Db): Promise<boolean> {
  const latest = await latestConsent(db ?? (await database()), purpose);
  return !!latest?.granted && latest.policyVersion === CONSENT_VERSIONS[purpose];
}

export async function requireConsent(purposes: Purpose | Purpose[], db?: Db): Promise<void> {
  for (const purpose of [purposes].flat()) {
    if (!(await isAllowed(purpose, db))) throw new ConsentRequiredError(purpose);
  }
}

type Effect = (purpose: Purpose) => Promise<void> | void;
const withdrawEffects = new Set<Effect>();

/** สิ่งที่ต้องหยุดทันทีเมื่อถอนความยินยอม เช่น ปิดการเชื่อมสายรัด */
export function onWithdraw(effect: Effect): () => void {
  withdrawEffects.add(effect);
  return () => withdrawEffects.delete(effect);
}

export async function grantConsent(purpose: Purpose): Promise<void> {
  await addConsent(await database(), purpose, true, CONSENT_VERSIONS[purpose]);
  notifyChanged(['consents']);
}

export async function withdrawConsent(purpose: Purpose): Promise<void> {
  await addConsent(await database(), purpose, false, CONSENT_VERSIONS[purpose]);
  for (const effect of withdrawEffects) await effect(purpose);
  notifyChanged(['consents']);
}

export interface ConsentState {
  purpose: Purpose;
  granted: boolean;
  /** เคยตอบแล้วหรือยัง */
  asked: boolean;
  changedAt: string | null;
}

export async function consentState(purpose: Purpose): Promise<ConsentState> {
  const db = await database();
  const latest = await latestConsent(db, purpose);
  return { purpose, granted: await isAllowed(purpose, db), asked: !!latest, changedAt: latest?.recordedAt ?? null };
}

export async function allConsentHistory(): Promise<ConsentEntry[]> {
  return consentHistory(await database());
}
