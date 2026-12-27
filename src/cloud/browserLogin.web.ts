// เข้าสู่ระบบผ่านหน้าเว็บของผู้ให้บริการ ในเบราว์เซอร์ไปทั้งหน้าแล้วกลับมาที่ /login พร้อมรหัสใช้ครั้งเดียว
const BASE = process.env.EXPO_BASE_URL ?? '';

export const REDIRECT = typeof window === 'undefined' ? '' : `${window.location.origin}${BASE}/login`;

/** หน้าต่างแยกถูกบล็อกบ่อยบน iPhone จึงเปลี่ยนทั้งหน้า ตอนกลับมา src/app/login.tsx เป็นคนอ่านรหัสจากลิงก์ */
export async function openLogin(url: string): Promise<string | null> {
  window.location.assign(url);
  return null;
}

/** ลบรหัสออกจากแถบที่อยู่ กดโหลดใหม่จึงไม่ใช้รหัสเดิมซ้ำ */
export const forgetLink = (): void => window.history.replaceState(window.history.state, '', window.location.pathname);
