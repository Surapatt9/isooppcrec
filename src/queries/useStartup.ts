// เปิดแอป: เปิดฐานข้อมูล ตั้งภาษา ล็อก และงานดูแลข้อมูลประจำวัน
import { useSyncExternalStore } from 'react';

import { startAutoSync } from '@/cloud/cloudSync';
import { readState, writeState } from '@/db/localState';
import {
  closeDatabase, database, destroyDatabase, EncryptionMissingError, KeyLockedError, KeyLostError, NoStorageError, onStorageLost, OpenElsewhereError, takeOverStorage,
} from '@/db/open';
import { readPreferences } from '@/db/profile';
import { startScoring } from '@/engine/scores';
import { setDisplay } from '@/i18n';
import { appLeft, appReturned, loadLock, unlockWith } from '@/privacy/appLock';
import { runRetention } from '@/privacy/retention';
import { clearExports } from '@/reports/share';
import { webApp } from './useWebApp';

/** สามข้อท้ายเกิดได้เฉพาะในเบราว์เซอร์: ต้องใส่รหัส เปิดอยู่ในหน้าต่างอื่น และไม่มีที่เก็บข้อมูลที่ใช้ได้ */
export type Phase = 'opening' | 'ready' | 'keyLost' | 'notEncrypted' | 'failed' | 'locked' | 'elsewhere' | 'noStorage';
interface Startup {
  phase: Phase;
  /** เคยผ่านหน้าเริ่มใช้งานแล้ว */
  welcomed: boolean;
}

const WELCOMED = 'onboarding.done';
let startup: Startup = { phase: 'opening', welcomed: false };
const listeners = new Set<() => void>();
function set(next: Startup): void {
  startup = next;
  listeners.forEach((l) => l());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useStartup = (): Startup => useSyncExternalStore(subscribe, () => startup, () => startup);

let stopSync: (() => void) | null = null;

const WHY: [new (message?: string) => Error, Phase][] = [
  [KeyLostError, 'keyLost'], [EncryptionMissingError, 'notEncrypted'], [KeyLockedError, 'locked'], [OpenElsewhereError, 'elsewhere'], [NoStorageError, 'noStorage'],
];

// หน้าต่างอื่นรับช่วงต่อแล้ว หน้านี้ต้องหยุดทันทีเพื่อไม่ให้แสดงค่าที่เก่าแล้ว
onStorageLost(() => {
  stopSync?.();
  stopSync = null;
  void closeDatabase().catch(() => undefined);
  set({ ...startup, phase: 'elsewhere' });
});

export async function openApp(): Promise<void> {
  try {
    const db = await database();
    setDisplay((await readPreferences(db)).display);
    await loadLock();
    startScoring();
    set({ phase: 'ready', welcomed: (await readState<boolean>(db, WELCOMED)) ?? false });
  } catch (error) {
    set({ ...startup, phase: WHY.find(([kind]) => error instanceof kind)?.[1] ?? 'failed' });
    return;
  }
  stopSync?.();
  stopSync = startAutoSync();
  // งานเก็บกวาดล้มเหลวต้องไม่ทำให้เปิดแอปไม่ได้ ครั้งหน้าจะลองใหม่เอง
  await runRetention().catch(() => undefined);
  try {
    clearExports();
  } catch {
    // ไฟล์ชั่วคราวที่ลบไม่ได้ ระบบจะล้างให้เองเมื่อพื้นที่เต็ม
  }
}

export async function finishWelcome(): Promise<void> {
  await writeState(await database(), WELCOMED, true);
  void webApp.keepData();
  set({ ...startup, welcomed: true });
}

/** คืน false เมื่อรหัสผิด */
export async function unlockApp(passcode: string): Promise<boolean> {
  if (!(await unlockWith(passcode))) return false;
  await openApp();
  return true;
}

/** ใช้หน้าต่างนี้แทนหน้าต่างที่เปิดอยู่ก่อน */
export async function continueHere(): Promise<void> {
  await takeOverStorage();
  await openApp();
}

/** หลังลบทุกอย่าง แอปกลับไปเหมือนเพิ่งติดตั้ง */
export async function restartApp(): Promise<void> {
  set({ phase: 'opening', welcomed: false });
  await openApp();
}

/** ไฟล์เดิมเปิดไม่ได้อีกแล้วเพราะไม่มีกุญแจ จึงลบแล้วสร้างใหม่ */
export async function startOver(): Promise<void> {
  await destroyDatabase();
  await restartApp();
}

export const appState = { left: () => appLeft(), returned: () => appReturned() };
