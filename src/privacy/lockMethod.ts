// วิธีล็อกในมือถือ: ใบหน้า ลายนิ้วมือ หรือรหัสของมือถือ ฝั่งเบราว์เซอร์อยู่ใน lockMethod.web.ts
import * as LocalAuthentication from 'expo-local-authentication';
import * as ScreenCapture from 'expo-screen-capture';
import { Platform } from 'react-native';

/** phone คือถามระบบของมือถือ passcode คือรหัสของแอปเอง */
export const METHOD = 'phone' as 'phone' | 'passcode';
/** ซ่อนภาพในรายการแอปได้จริงหรือไม่ */
export const CAN_HIDE: boolean = true;
const KEY = 'privacy.lock';

export async function canLock(): Promise<boolean> {
  return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;
}

/** รหัสของมือถือใช้แทนใบหน้าหรือลายนิ้วมือได้ ผู้ใช้จึงไม่ถูกล็อกออกจากข้อมูลของตัวเอง */
export async function authenticate(promptMessage: string, cancelLabel: string): Promise<boolean> {
  return (await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel, disableDeviceFallback: false })).success;
}

/** ให้ระบบบังภาพในรายการแอป บน Android วิธีนี้กันการจับภาพหน้าจอด้วย */
export async function hideFromSwitcher(on: boolean): Promise<void> {
  if (Platform.OS === 'ios') {
    await (on ? ScreenCapture.enableAppSwitcherProtectionAsync(1) : ScreenCapture.disableAppSwitcherProtectionAsync());
  } else if (Platform.OS === 'android') {
    await (on ? ScreenCapture.preventScreenCaptureAsync(KEY) : ScreenCapture.allowScreenCaptureAsync(KEY));
  }
}

// รหัสของแอปมีเฉพาะในเบราว์เซอร์
export const hasPasscode = async (): Promise<boolean> => false;
export const enterPasscode = async (_passcode: string): Promise<boolean> => false;
export const setPasscode = async (_passcode: string): Promise<void> => {
  throw new Error('no_passcode_on_phone');
};
export const clearPasscode = async (_passcode: string): Promise<boolean> => false;
