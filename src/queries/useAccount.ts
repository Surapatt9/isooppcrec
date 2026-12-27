// บัญชี การเข้าสู่ระบบสองขั้น และการลบบัญชี ทุกคำสั่งคืนรหัสปัญหาที่หน้าจอมีข้อความรองรับ
import * as Linking from 'expo-linking';

import { cloudReady } from '@/cloud/client';
import { deleteAccountAndData, eraseHere } from '@/cloud/deleteAccount';
import { problemOf, type CloudProblem } from '@/cloud/problems';
import * as session from '@/cloud/session';
import * as factors from '@/cloud/twoFactor';
import { useLive, type Live } from './useLive';

export { cloudReady } from '@/cloud/client';
export { appleOnThisPhone, PASSWORD_MIN, type Account } from '@/cloud/session';
export type { CloudProblem } from '@/cloud/problems';
export type { Authenticator, NewAuthenticator } from '@/cloud/twoFactor';

export const useAccount = (): Live<session.Account | null> => useLive(['account'], '', session.currentAccount);

export type Outcome<T> = { ok: T; problem?: undefined } | { ok?: undefined; problem: CloudProblem };

async function attempt<T>(work: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: await work() };
  } catch (error) {
    return { problem: problemOf(error) };
  }
}

export const account = {
  signIn: (email: string, password: string) => attempt(() => session.signIn(email, password)),
  signUp: (email: string, password: string) => attempt(() => session.signUp(email, password)),
  signInWith: (provider: 'apple' | 'google') => attempt(() => session.signInWith(provider)),
  sendReset: (email: string) => attempt(() => session.sendPasswordReset(email)),
  setPassword: (password: string) => attempt(() => session.setNewPassword(password)),
  openLink: (url: string) => attempt(() => session.openLink(url)),
  confirmCode: (code: string, id?: string) => attempt(() => factors.confirmCode(code, id)),
  addAuthenticator: (name: string) => attempt(() => factors.addAuthenticator(name)),
  removeAuthenticator: (id: string) => attempt(() => factors.removeAuthenticator(id)),
  signOut: () => session.signOut(),
  /** ลบบนคลาวด์ก่อน ถ้าไม่สำเร็จข้อมูลในเครื่องยังอยู่ */
  deleteEverything: () => attempt(() => (cloudReady ? deleteAccountAndData() : eraseHere())),
  openAuthenticatorApp: async (link: string) => {
    // เครื่องที่ไม่มีแอปยืนยันจะเปิดลิงก์ไม่ได้ ผู้ใช้ยังพิมพ์รหัสเองได้
    await Linking.openURL(link).catch(() => undefined);
  },
};

/** อ่านรายชื่อแอปยืนยันจากเซิร์ฟเวอร์ ต้องมีอินเทอร์เน็ต */
export function useAuthenticators(on: boolean): Live<Outcome<factors.Authenticator[]>> {
  return useLive(['account'], String(on), () => (on ? attempt(factors.authenticators) : Promise.resolve({ ok: [] })));
}
