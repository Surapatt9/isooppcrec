// วิธีล็อกในเบราว์เซอร์: รหัสของแอปเอง ซึ่งใช้ห่อกุญแจของฐานข้อมูลด้วย (src/db/key.web.ts)
// เว็บสั่งให้ระบบซ่อนภาพในรายการแอปหรือกันการจับภาพไม่ได้ จึงไม่มีตัวเลือกนี้ให้กด
export { clearPasscode, enterPasscode, hasPasscode, setPasscode } from '../db/key.web';

export const METHOD = 'passcode' as 'phone' | 'passcode';
export const CAN_HIDE: boolean = false;
export const canLock = async (): Promise<boolean> => true;
export const authenticate = async (_prompt: string, _cancel: string): Promise<boolean> => false;
export const hideFromSwitcher = async (_on: boolean): Promise<void> => {};
