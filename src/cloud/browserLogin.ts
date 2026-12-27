// เข้าสู่ระบบผ่านหน้าเว็บของผู้ให้บริการ ในมือถือเปิดหน้าต่างของระบบแล้วกลับเข้าแอปเอง
import * as WebBrowser from 'expo-web-browser';

export const REDIRECT = 'isoop://login';

/** คืนลิงก์ที่พากลับมา หรือ null เมื่อผู้ใช้ปิดหน้าต่างเอง */
export async function openLogin(url: string): Promise<string | null> {
  const result = await WebBrowser.openAuthSessionAsync(url, REDIRECT);
  return result.type === 'success' ? result.url : null;
}

/** ลิงก์ในมือถือไม่ค้างอยู่ที่ใด */
export const forgetLink = (): void => {};
