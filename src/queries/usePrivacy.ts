// ความยินยอม การล็อก การสำรองบนคลาวด์ การลบ และการกู้คืน
import { useSyncExternalStore } from 'react';

import { cloudReady } from '@/cloud/client';
import { cloudState, enableCloud, eraseCloudCopy, syncNow, type CloudState } from '@/cloud/cloudSync';
import { problemOf, type CloudProblem } from '@/cloud/problems';
import { t } from '@/i18n';
import { allConsentHistory, consentState, grantConsent, withdrawConsent, type ConsentEntry, type ConsentState, type Purpose } from '@/privacy/consents';
import { canLock, CAN_HIDE, lockSnapshot, lockWith, METHOD, onLockChange, removePasscode, setHideScreen, setLock } from '@/privacy/appLock';
import { countToErase, eraseByKind, type EraseChoice } from '@/privacy/deleteData';
import { isBackupError, pickBackup, readBackupInfo, restoreFrom, type BackupInfo, type BackupProblem } from '@/reports/backupFile';
import type { MadeFile } from '@/reports/share';
import { useLive, type Live } from './useLive';

export { consentText, type ConsentText } from '@/privacy/consentTexts';
export { PASSCODE_MIN } from '@/privacy/appLock';
export type { BackupProblem } from '@/reports/backupFile';
export type { ConsentEntry, ConsentState, Purpose } from '@/privacy/consents';
export type { EraseChoice } from '@/privacy/deleteData';
export type { CloudState } from '@/cloud/cloudSync';

/** ข้อที่มีฟีเจอร์ใช้จริงในเวอร์ชันนี้ ข้อของ SDK, AI และการแจ้งเตือนจะเพิ่มพร้อมฟีเจอร์ */
export const PURPOSES_IN_USE: readonly Purpose[] = cloudReady ? ['process_health_data', 'cloud_sync', 'cross_border_transfer'] : ['process_health_data'];
export const isPurposeInUse = (name: string): name is Purpose => (PURPOSES_IN_USE as readonly string[]).includes(name);

export const useConsents = (): Live<ConsentState[]> => useLive(['consents'], '', () => Promise.all(PURPOSES_IN_USE.map(consentState)));
export const useConsent = (purpose: Purpose): Live<ConsentState> => useLive(['consents'], purpose, () => consentState(purpose));
export const useConsentHistory = (): Live<ConsentEntry[]> => useLive(['consents'], '', allConsentHistory);

/** คลาวด์ต้องยินยอมสองข้อ ตอบข้อแรกแล้วจึงถามข้อถัดไป คืนข้อที่ต้องถามต่อ หรือ null */
export async function grant(purpose: Purpose): Promise<Purpose | null> {
  await grantConsent(purpose);
  if (purpose === 'cloud_sync' && !(await consentState('cross_border_transfer')).granted) return 'cross_border_transfer';
  return null;
}

/** ถอนข้อส่งข้ามประเทศแล้ว คลาวด์ทำงานไม่ได้ จึงถอนให้พร้อมกันตามที่ข้อความบอกไว้ */
export async function withdraw(purpose: Purpose): Promise<void> {
  await withdrawConsent(purpose);
  if (purpose === 'cross_border_transfer' && (await consentState('cloud_sync')).granted) await withdrawConsent('cloud_sync');
}

export const useCloud = (): Live<CloudState> => useLive(['user_preferences', 'sync_history', 'consents', 'account'], '', cloudState);
export const cloudActions = {
  enable: async (): Promise<CloudProblem | null> => enableCloud().catch(problemOf),
  sync: (): Promise<CloudProblem | null> => syncNow('manual'),
  eraseCopy: async (): Promise<CloudProblem | null> => eraseCloudCopy().then(() => null, problemOf),
};

export const useLock = () => useSyncExternalStore(onLockChange, lockSnapshot, lockSnapshot);
export const lockActions = {
  available: canLock,
  setLock: (on: boolean) => setLock(on, t(on ? 'lock.turnOn' : 'lock.turnOff'), t('common.cancel')),
  setHideScreen,
  /** ในเบราว์เซอร์ใช้รหัสของแอปเอง จึงต้องเปิดแผ่นให้ตั้งรหัส */
  byPasscode: METHOD === 'passcode',
  canHide: CAN_HIDE,
  setPasscode: lockWith,
  removePasscode,
};

export const erase = { count: countToErase, run: (choice: EraseChoice) => eraseByKind(choice) };

export type RestoreStep = { file: MadeFile; info: BackupInfo } | { problem: BackupProblem | 'failed' };
const restoreProblem = (error: unknown): { problem: BackupProblem | 'failed' } => ({ problem: isBackupError(error) ? error.problem : 'failed' });

export const restore = {
  pick: pickBackup,
  inspect: async (file: MadeFile, passphrase: string): Promise<RestoreStep> =>
    readBackupInfo(file, passphrase).then((info) => ({ file, info }), restoreProblem),
  run: async (file: MadeFile, passphrase: string): Promise<RestoreStep> =>
    restoreFrom(file, passphrase).then((info) => ({ file, info }), restoreProblem),
};
