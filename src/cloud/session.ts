// บัญชี: สมัคร เข้าสู่ระบบ ลืมรหัส และออกจากระบบ บัญชีจำเป็นเฉพาะเมื่อเปิดคลาวด์ AI หรือ Strava
import type { Session } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import { notifyChanged } from '../db/changes';
import { readState, writeState } from '../db/localState';
import { database } from '../db/open';
import { savePreferences } from '../db/profile';
import { clearQueue } from '../db/syncLog';
import { forgetLink, openLogin, REDIRECT } from './browserLogin';
import { cloud, cloudReady } from './client';
import { CloudError, orThrow } from './problems';

export const PASSWORD_MIN = 12;
const ACCOUNT = 'cloud.account';

/** จำไว้ในเครื่องเพื่อบอกได้ว่าใช้บัญชีใดแม้ไม่มีอินเทอร์เน็ต */
interface Remembered {
  id: string;
  email: string | null;
}

export interface Account {
  email: string | null;
  /** บัญชีเปิดสองขั้นไว้และยังไม่ได้ใส่รหัสในเครื่องนี้ */
  needsSecondStep: boolean;
}

export type SignInResult = 'done' | 'second_step';

let watching: { unsubscribe(): void } | null = null;

/** เซิร์ฟเวอร์ยกเลิก session ได้ เช่น เปลี่ยนรหัสจากเครื่องอื่น เครื่องนี้ต้องรู้และหยุดซิงก์ */
function watch(): void {
  if (watching) return;
  watching = cloud().auth.onAuthStateChange((event) => {
    // ห้ามเรียก cloud().auth ในนี้ ไลบรารีล็อกไว้ระหว่างส่งเหตุการณ์
    if (event === 'SIGNED_OUT') setTimeout(() => void forgetAccount().catch(() => undefined), 0);
  }).data.subscription;
}

export function stopWatching(): void {
  watching?.unsubscribe();
  watching = null;
}

async function remember({ user }: Session): Promise<SignInResult> {
  watch();
  await writeState(await database(), ACCOUNT, { id: user.id, email: user.email ?? null } satisfies Remembered);
  notifyChanged(['account']);
  return (await secondStepNeeded()) ? 'second_step' : 'done';
}

/** ข้อมูลในเครื่องอยู่ครบ หยุดเฉพาะการส่งขึ้นคลาวด์ */
async function forgetAccount(): Promise<void> {
  const db = await database();
  if (!(await readState(db, ACCOUNT))) return;
  await writeState(db, ACCOUNT, null);
  await savePreferences(db, { cloudSync: false });
  await clearQueue(db, 'cloud');
  notifyChanged(['account', 'user_preferences']);
}

export async function secondStepNeeded(): Promise<boolean> {
  const { currentLevel, nextLevel } = orThrow(await cloud().auth.mfa.getAuthenticatorAssuranceLevel());
  return nextLevel === 'aal2' && currentLevel !== 'aal2';
}

export async function currentAccount(): Promise<Account | null> {
  if (!cloudReady) return null;
  const known = await readState<Remembered>(await database(), ACCOUNT);
  if (!known) return null;
  watch();
  return { email: known.email, needsSecondStep: await secondStepNeeded().catch(() => false) };
}

/** รหัสผู้ใช้บนคลาวด์ ใช้เมื่อกำลังจะส่งหรือรับข้อมูลเท่านั้น */
export async function signedInUser(): Promise<string> {
  const { session } = orThrow(await cloud().auth.getSession());
  if (!session) throw new CloudError('signed_out');
  if (await secondStepNeeded()) throw new CloudError('second_step');
  return session.user.id;
}

/** คำตอบเหมือนกันไม่ว่าอีเมลนี้มีบัญชีแล้วหรือไม่ คนอื่นจึงใช้หน้าสมัครตรวจว่าใครใช้แอปไม่ได้ */
export async function signUp(email: string, password: string): Promise<'check_email' | SignInResult> {
  const answer = await cloud().auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: REDIRECT } });
  if (answer.error && ['user_already_exists', 'email_exists'].includes(answer.error.code ?? '')) return 'check_email';
  const { session } = orThrow(answer);
  return session ? remember(session) : 'check_email';
}

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const { session } = orThrow(await cloud().auth.signInWithPassword({ email: email.trim(), password }));
  return remember(session);
}

export async function sendPasswordReset(email: string): Promise<void> {
  // เซิร์ฟเวอร์ตอบเหมือนกันแม้ไม่มีอีเมลนี้ หน้าจอจึงใช้ข้อความเดียวกันทุกกรณี
  orThrow(await cloud().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${REDIRECT}?reset=1` }));
}

export async function setNewPassword(password: string): Promise<void> {
  orThrow(await cloud().auth.updateUser({ password }));
}

export const appleOnThisPhone = Platform.OS === 'ios';

const enabled = (process.env.EXPO_PUBLIC_SIGN_IN_PROVIDERS ?? '').split(',').map((name: string) => name.trim());
/** แสดงเฉพาะที่เปิดใน Supabase แล้ว ไม่เช่นนั้นปุ่มจะพาไปหน้าข้อผิดพลาด App Store กำหนดให้มีปุ่ม Apple เมื่อมีผู้ให้บริการอื่น จึงวางไว้ก่อนบน iPhone */
export const PROVIDERS = (appleOnThisPhone ? (['apple', 'google'] as const) : (['google', 'apple'] as const)).filter((name) => enabled.includes(name));

/** คืน null เมื่อผู้ใช้ปิดหน้าต่างเอง */
export async function signInWith(provider: 'apple' | 'google'): Promise<SignInResult | null> {
  return provider === 'apple' && appleOnThisPhone ? signInWithApple() : signInWithBrowser(provider);
}

async function signInWithApple(): Promise<SignInResult | null> {
  const nonce = Crypto.randomUUID();
  try {
    const { identityToken } = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce),
    });
    if (!identityToken) throw new CloudError('server');
    const { session } = orThrow(await cloud().auth.signInWithIdToken({ provider: 'apple', token: identityToken, nonce }));
    return remember(session);
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null;
    throw error;
  }
}

async function signInWithBrowser(provider: 'apple' | 'google'): Promise<SignInResult | null> {
  const { url } = orThrow(await cloud().auth.signInWithOAuth({ provider, options: { redirectTo: REDIRECT, skipBrowserRedirect: true } }));
  const back = await openLogin(url);
  return back ? (await openLink(back)).result : null;
}

/** เปิดแอปจากลิงก์ในอีเมลหรือหลังเข้าสู่ระบบในเบราว์เซอร์ ลิงก์มีแค่รหัสใช้ครั้งเดียว ไม่มี token */
export async function openLink(link: string): Promise<{ result: SignInResult; reset: boolean }> {
  const { searchParams } = new URL(link);
  const code = searchParams.get('code');
  forgetLink();
  if (!code) throw new CloudError(searchParams.get('error_code') === 'provider_disabled' ? 'provider_off' : 'expired_link');
  const { session } = orThrow(await cloud().auth.exchangeCodeForSession(code));
  return { result: await remember(session), reset: searchParams.get('reset') === '1' };
}

export async function signOut(): Promise<void> {
  // ออกจากระบบในเครื่องนี้ได้แม้ไม่มีอินเทอร์เน็ต
  await cloud().auth.signOut({ scope: 'local' }).catch(() => undefined);
  await forgetAccount();
}
