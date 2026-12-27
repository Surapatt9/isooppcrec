// กุญแจของฐานข้อมูล สุ่มครั้งเดียวตอนเปิดแอปครั้งแรก และไม่ออกจากเครื่องนี้
import { getRandomBytes } from 'expo-crypto';

import { deleteSecret, readSecret, saveSecret } from './secrets';

// ชื่อเดิมก่อนแอปเปลี่ยนชื่อเป็น isoop ถ้าเปลี่ยนตาม แอปจะหาข้อมูลเดิมไม่พบ
const NAME = 'loop-health.database-key';

export async function readKey(): Promise<string | null> {
  const key = await readSecret(NAME);
  return key && /^[0-9a-f]{64}$/.test(key) ? key : null;
}

export async function createKey(): Promise<string> {
  const key = Array.from(getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
  await saveSecret(NAME, key);
  // อ่านกลับก่อนใช้ ถ้าเก็บไม่สำเร็จแล้วสร้างฐานข้อมูลไป จะเปิดอีกไม่ได้
  if ((await readKey()) !== key) throw new Error('key_not_saved');
  return key;
}

export const deleteKey = (): Promise<void> => deleteSecret(NAME);
