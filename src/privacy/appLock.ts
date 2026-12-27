// ล็อกแอปและบังหน้าจอตอนสลับแอป ผู้ใช้เปิดเองทั้งสองอย่าง วิธียืนยันตัวของแต่ละที่อยู่ใน lockMethod
import { readState, writeState } from '../db/localState';
import { database } from '../db/open';
import * as method from './lockMethod';

export { canLock, CAN_HIDE, METHOD } from './lockMethod';

export interface LockSettings {
  lock: boolean;
  hideScreen: boolean;
}
export interface LockSnapshot extends LockSettings {
  locked: boolean;
  /** บังเนื้อหาไว้ระหว่างที่แอปไม่ได้อยู่หน้าจอ */
  covered: boolean;
}

/** กลับเข้าแอปภายในเวลานี้ไม่ต้องปลดล็อกซ้ำ */
export const GRACE_MS = 60_000;
/** รหัสของแอปในเบราว์เซอร์ */
export const PASSCODE_MIN = 6;
const KEY = 'privacy.lock';

let snapshot: LockSnapshot = { lock: false, hideScreen: false, locked: false, covered: false };
let leftAt: number | null = null;
const listeners = new Set<() => void>();

function set(change: Partial<LockSnapshot>): void {
  snapshot = { ...snapshot, ...change };
  listeners.forEach((l) => l());
}

export const lockSnapshot = (): LockSnapshot => snapshot;
export function onLockChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** เรียกครั้งเดียวหลังเปิดฐานข้อมูล เปิดแอปใหม่ต้องปลดล็อกเสมอ */
export async function loadLock(): Promise<void> {
  if (method.METHOD === 'passcode') {
    // เปิดฐานข้อมูลได้แล้วแปลว่าใส่รหัสถูกแล้ว ไม่ต้องถามซ้ำ
    leftAt = null;
    return set({ lock: await method.hasPasscode(), hideScreen: false, locked: false, covered: false });
  }
  const saved = await readState<LockSettings>(await database(), KEY);
  leftAt = null;
  set({ lock: saved?.lock ?? false, hideScreen: saved?.hideScreen ?? false, locked: saved?.lock ?? false });
  await method.hideFromSwitcher(snapshot.hideScreen);
}

export async function unlock(prompt: string, cancel: string): Promise<boolean> {
  if (!snapshot.locked) return true;
  // ผู้ใช้ถอดรหัสของมือถือออกแล้ว จึงไม่มีอะไรให้ตรวจ ถ้าไม่ปลดล็อก ข้อมูลจะเปิดไม่ได้อีก
  const ok = !(await method.canLock()) || (await method.authenticate(prompt, cancel));
  if (ok) set({ locked: false });
  return ok;
}

/** ทั้งเปิดและปิดต้องยืนยันตัวก่อน คนที่หยิบมือถือไปจึงปิดล็อกไม่ได้ */
export async function setLock(on: boolean, prompt: string, cancel: string): Promise<boolean> {
  if (!(await method.canLock()) || !(await method.authenticate(prompt, cancel))) return false;
  set({ lock: on, locked: false });
  await save();
  return true;
}

/** ปลดหน้าล็อกที่ขึ้นหลังออกจากแอปนาน ส่วนตอนเปิดแอปใหม่ src/queries/useStartup.ts เป็นคนถาม */
export async function unlockWith(passcode: string): Promise<boolean> {
  const ok = await method.enterPasscode(passcode);
  if (ok) set({ locked: false });
  return ok;
}
export async function lockWith(passcode: string): Promise<void> {
  if ([...passcode].length < PASSCODE_MIN) throw new Error('passcode_too_short');
  await method.setPasscode(passcode);
  set({ lock: true, locked: false });
}
export async function removePasscode(passcode: string): Promise<boolean> {
  const ok = await method.clearPasscode(passcode);
  if (ok) set({ lock: false, locked: false });
  return ok;
}

export async function setHideScreen(on: boolean): Promise<void> {
  set({ hideScreen: on });
  await save();
  await method.hideFromSwitcher(snapshot.hideScreen);
}

/** เรียกเมื่อ AppState เปลี่ยน */
export function appLeft(now = Date.now()): void {
  leftAt ??= now;
  // บังตั้งแต่ตอนออก เพื่อไม่ให้เห็นค่าแวบหนึ่งก่อนหน้าล็อกขึ้นตอนกลับเข้ามา
  if (snapshot.lock || snapshot.hideScreen) set({ covered: true });
}
export function appReturned(now = Date.now()): void {
  const away = leftAt === null ? 0 : now - leftAt;
  leftAt = null;
  // เวลาถอยหลังแปลว่านาฬิกาถูกเปลี่ยน ให้ล็อกไว้ก่อน
  const lock = snapshot.lock && (away > GRACE_MS || away < 0);
  set({ covered: false, locked: snapshot.locked || lock });
}

async function save(): Promise<void> {
  await writeState(await database(), KEY, { lock: snapshot.lock, hideScreen: snapshot.hideScreen } satisfies LockSettings);
}
