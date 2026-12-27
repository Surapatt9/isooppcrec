// จำลองมือถือหลายเครื่องในการทดสอบเดียว แต่ละเครื่องมีโค้ด หน่วยความจำ ฐานข้อมูล และกุญแจของตัวเอง
import type * as App from './phoneModules';

export type Phone = typeof App;

export async function newPhone(name: string): Promise<Phone> {
  let phone!: Phone;
  process.env.TEST_PHONE = `-${name}`;
  await jest.isolateModulesAsync(async () => {
    phone = require('./phoneModules') as Phone;
    // อ่านที่เก็บของเครื่องนี้ให้เสร็จก่อนสร้างเครื่องถัดไป
    await phone.app.freshInstall();
  });
  delete process.env.TEST_PHONE;
  // แพ็กเกจ expo ติดตั้ง fetch แบบเนทีฟทุกครั้งที่ถูกโหลด จึงต้องใส่ของ Node กลับหลังโหลดเสร็จ
  for (const [name, value] of Object.entries((globalThis as { nodeWeb?: object }).nodeWeb ?? {})) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  return phone;
}
