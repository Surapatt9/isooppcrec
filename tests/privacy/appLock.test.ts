import * as LocalAuthentication from 'expo-local-authentication';

import { appLeft, appReturned, GRACE_MS, loadLock, lockSnapshot, setHideScreen, setLock, unlock } from '@/privacy/appLock';

import { freshInstall } from '../support/app';

jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1 },
  getEnrolledLevelAsync: jest.fn(async () => 1),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));
jest.mock('expo-screen-capture', () => ({
  enableAppSwitcherProtectionAsync: jest.fn(async () => undefined),
  disableAppSwitcherProtectionAsync: jest.fn(async () => undefined),
  preventScreenCaptureAsync: jest.fn(async () => undefined),
  allowScreenCaptureAsync: jest.fn(async () => undefined),
}));
const authenticate = jest.mocked(LocalAuthentication.authenticateAsync);
const level = jest.mocked(LocalAuthentication.getEnrolledLevelAsync);

describe('ล็อกแอป', () => {
  beforeEach(async () => {
    await freshInstall();
    await loadLock();
    authenticate.mockResolvedValue({ success: true });
    level.mockResolvedValue(1);
  });

  it('ไม่ได้เปิดล็อก ไม่ถามและไม่บัง', () => {
    appLeft(0);
    expect(lockSnapshot().covered).toBe(false);
    appReturned(GRACE_MS * 10);
    expect(lockSnapshot().locked).toBe(false);
  });

  it('ถามเมื่อกลับเข้าแอปเกิน 1 นาที และบังหน้าจอตั้งแต่ตอนออก', async () => {
    expect(await setLock(true, 'p', 'c')).toBe(true);
    appLeft(0);
    expect(lockSnapshot().covered).toBe(true);
    appReturned(GRACE_MS);
    expect(lockSnapshot()).toMatchObject({ locked: false, covered: false });
    appLeft(0);
    appReturned(GRACE_MS + 1);
    expect(lockSnapshot().locked).toBe(true);
    expect(await unlock('p', 'c')).toBe(true);
    expect(lockSnapshot().locked).toBe(false);
  });

  it('เปิดแอปใหม่ต้องปลดล็อก และตั้งเวลาเครื่องย้อนหลังไม่ช่วยให้ข้ามล็อก', async () => {
    await setLock(true, 'p', 'c');
    await loadLock();
    expect(lockSnapshot().locked).toBe(true);
    await unlock('p', 'c');
    appLeft(GRACE_MS * 5);
    appReturned(0);
    expect(lockSnapshot().locked).toBe(true);
  });

  it('ยืนยันตัวไม่ผ่าน ปลดหรือปิดล็อกไม่ได้', async () => {
    await setLock(true, 'p', 'c');
    await loadLock();
    authenticate.mockResolvedValue({ success: false, error: 'user_cancel' });
    expect(await unlock('p', 'c')).toBe(false);
    expect(await setLock(false, 'p', 'c')).toBe(false);
    expect(lockSnapshot()).toMatchObject({ lock: true, locked: true });
  });

  it('มือถือไม่ได้ตั้งรหัส เปิดล็อกไม่ได้ และถ้าถอดรหัสออกภายหลังผู้ใช้ยังเข้าแอปได้', async () => {
    level.mockResolvedValue(0);
    expect(await setLock(true, 'p', 'c')).toBe(false);
    level.mockResolvedValue(1);
    await setLock(true, 'p', 'c');
    await loadLock();
    level.mockResolvedValue(0);
    expect(await unlock('p', 'c')).toBe(true);
  });

  it('ซ่อนหน้าจอใช้ได้โดยไม่ต้องล็อก', async () => {
    await setHideScreen(true);
    appLeft(0);
    expect(lockSnapshot().covered).toBe(true);
    appReturned(GRACE_MS * 2);
    expect(lockSnapshot()).toMatchObject({ covered: false, locked: false });
  });
});
