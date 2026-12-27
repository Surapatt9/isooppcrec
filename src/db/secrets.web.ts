// ความลับขนาดเล็กในเบราว์เซอร์ เข้ารหัสก่อนเก็บเสมอ รายละเอียดอยู่ใน web/vault.ts
import { deleteRaw, deviceKey, readRaw, saveRaw, seal, unseal, type Sealed } from './web/vault';

/** คืน null เมื่อไม่มี หรือเปิดไม่ได้เพราะกุญแจของเบราว์เซอร์หายไป */
export async function readSecret(name: string): Promise<string | null> {
  const sealed = await readRaw<Sealed>(name);
  if (!sealed) return null;
  return unseal(sealed, await deviceKey()).then((bytes) => new TextDecoder().decode(bytes), () => null);
}

export async function saveSecret(name: string, value: string): Promise<void> {
  await saveRaw(name, await seal(await deviceKey(), new TextEncoder().encode(value)));
}

export const deleteSecret = deleteRaw;
