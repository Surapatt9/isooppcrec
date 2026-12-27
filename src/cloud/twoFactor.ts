// เข้าสู่ระบบสองขั้นด้วยแอปยืนยันตัวตน (TOTP) ไม่มีรหัสสำรอง จึงให้เพิ่มแอปยืนยันได้หลายเครื่อง
import { notifyChanged } from '../db/changes';
import { cloud } from './client';
import { CloudError, orThrow, problemOf } from './problems';

export interface Authenticator {
  id: string;
  name: string;
  addedAt: string;
}

export interface NewAuthenticator {
  id: string;
  /** เปิดแอปยืนยันในเครื่องเดียวกันได้ด้วยลิงก์นี้ */
  link: string;
  /** พิมพ์เองในแอปยืนยันของอีกเครื่อง */
  secret: string;
}

export async function authenticators(): Promise<Authenticator[]> {
  const { totp } = orThrow(await cloud().auth.mfa.listFactors());
  return totp.map((f) => ({ id: f.id, name: f.friendly_name ?? '', addedAt: f.created_at }));
}

export async function addAuthenticator(name: string): Promise<NewAuthenticator> {
  // ลบรายการที่เริ่มไว้แต่ไม่ได้ยืนยัน มิฉะนั้นชื่อเดิมจะซ้ำและตั้งใหม่ไม่ได้
  const { all } = orThrow(await cloud().auth.mfa.listFactors());
  for (const factor of all) {
    if (factor.status === 'unverified') await cloud().auth.mfa.unenroll({ factorId: factor.id });
  }
  const { id, totp } = orThrow(await cloud().auth.mfa.enroll({ factorType: 'totp', friendlyName: name, issuer: 'isoop' }));
  return { id, link: totp.uri, secret: totp.secret };
}

/** ใช้ทั้งตอนตั้งครั้งแรกและตอนเข้าสู่ระบบ */
export async function confirmCode(code: string, authenticatorId?: string): Promise<void> {
  const ids = authenticatorId ? [authenticatorId] : (await authenticators()).map((a) => a.id);
  let last: unknown;
  // รหัสหกหลักไม่บอกว่ามาจากแอปยืนยันเครื่องใด จึงลองทีละเครื่องที่ตั้งไว้
  for (const factorId of ids) {
    const { error } = await cloud().auth.mfa.challengeAndVerify({ factorId, code });
    if (!error) {
      notifyChanged(['account']);
      return;
    }
    last = error;
  }
  throw new CloudError(last ? problemOf(last) : 'signed_out');
}

export async function removeAuthenticator(id: string): Promise<void> {
  orThrow(await cloud().auth.mfa.unenroll({ factorId: id }));
  // ให้ token รอบใหม่สะท้อนระดับการยืนยันปัจจุบัน
  await cloud().auth.refreshSession();
  notifyChanged(['account']);
}
