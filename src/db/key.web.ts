// กุญแจของฐานข้อมูลในเบราว์เซอร์ ปกติเข้ารหัสด้วยกุญแจของเบราว์เซอร์
// เมื่อผู้ใช้ตั้งรหัสล็อก จะห่อเพิ่มอีกชั้นด้วยกุญแจที่คำนวณจากรหัส ไม่มีรหัสก็เปิดฐานข้อมูลไม่ได้จริง ไม่ใช่แค่บังหน้าจอ
import { KeyLockedError } from './errors';
import { deleteSecret, readSecret, saveSecret } from './secrets';
import { deviceKey, readRaw, saveRaw, seal, unseal, type Sealed } from './web/vault';

// ชื่อเดิมก่อนแอปเปลี่ยนชื่อเป็น isoop ถ้าเปลี่ยนตาม แอปจะหาข้อมูลเดิมไม่พบ
const NAME = 'loop-health.database-key';
const LOCKED = 'loop-health.locked-database-key';
/** จำนวนรอบของ PBKDF2-HMAC-SHA256 ตามคำแนะนำของ OWASP เก็บไปกับข้อมูลเพื่อเพิ่มภายหลังได้ */
const ROUNDS = 600_000;

interface LockedKey {
  salt: Uint8Array<ArrayBuffer>;
  rounds: number;
  /** ชั้นนอกเป็นกุญแจของเบราว์เซอร์ ชั้นในเป็นรหัสของผู้ใช้ */
  sealed: Sealed;
  innerIv: Uint8Array<ArrayBuffer>;
}

/** อยู่ในหน่วยความจำหลังใส่รหัสถูก หายไปเมื่อปิดหน้าต่าง */
let opened: string | null = null;

const isKey = (text: string | null): text is string => !!text && /^[0-9a-f]{64}$/.test(text);

/** แป้นพิมพ์ต่างเครื่องเรียงสระและวรรณยุกต์ไทยไม่เหมือนกัน จึงทำให้เป็นแบบเดียวก่อนใช้ */
async function fromPasscode(passcode: string, salt: Uint8Array<ArrayBuffer>, rounds: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passcode.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function openLocked(passcode: string): Promise<string | null> {
  const locked = await readRaw<LockedKey>(LOCKED);
  if (!locked) return null;
  try {
    const inner = { iv: locked.innerIv, data: await unseal(locked.sealed, await deviceKey()) };
    const key = new TextDecoder().decode(await unseal(inner, await fromPasscode(passcode, locked.salt, locked.rounds)));
    return isKey(key) ? key : null;
  } catch {
    return null;
  }
}

export const hasPasscode = async (): Promise<boolean> => !!(await readRaw(LOCKED));

export async function readKey(): Promise<string | null> {
  if (opened) return opened;
  if (await hasPasscode()) throw new KeyLockedError('passcode needed');
  const key = await readSecret(NAME);
  return isKey(key) ? key : null;
}

export async function createKey(): Promise<string> {
  const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
  await saveSecret(NAME, key);
  // อ่านกลับก่อนใช้ ถ้าเก็บไม่สำเร็จแล้วสร้างฐานข้อมูลไป จะเปิดอีกไม่ได้
  if ((await readKey()) !== key) throw new Error('key_not_saved');
  return key;
}

export async function deleteKey(): Promise<void> {
  opened = null;
  await deleteSecret(NAME);
  await deleteSecret(LOCKED);
}

/** รหัสถูกแล้วจึงเปิดฐานข้อมูลได้ คืน false เมื่อรหัสผิด */
export async function enterPasscode(passcode: string): Promise<boolean> {
  const key = await openLocked(passcode);
  if (key) opened = key;
  return key !== null;
}

/** ตั้งรหัสใหม่ เปิดด้วยรหัสนั้นได้จริงแล้วจึงลบสำเนาที่ไม่มีรหัส */
export async function setPasscode(passcode: string): Promise<void> {
  const key = await readKey();
  if (!key) throw new Error('no_key');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const inner = await seal(await fromPasscode(passcode, salt, ROUNDS), new TextEncoder().encode(key));
  await saveRaw(LOCKED, { salt, rounds: ROUNDS, innerIv: inner.iv, sealed: await seal(await deviceKey(), inner.data) } satisfies LockedKey);
  if ((await openLocked(passcode)) !== key) {
    await deleteSecret(LOCKED);
    throw new Error('passcode_not_saved');
  }
  opened = key;
  await deleteSecret(NAME);
}

/** เลิกใช้รหัส ต้องใส่รหัสเดิมถูกก่อน */
export async function clearPasscode(passcode: string): Promise<boolean> {
  const key = await openLocked(passcode);
  if (!key) return false;
  await saveSecret(NAME, key);
  if ((await readSecret(NAME)) !== key) throw new Error('key_not_saved');
  await deleteSecret(LOCKED);
  opened = null;
  return true;
}
