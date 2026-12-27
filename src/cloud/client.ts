// ตัวเชื่อม Supabase ใช้กุญแจสาธารณะเท่านั้น และเก็บ session ในฐานข้อมูลที่เข้ารหัส ไม่ใช่ที่เก็บทั่วไปของแอป
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';

import { readState, writeState } from '../db/localState';
import { database } from '../db/open';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/** ไม่ได้ตั้งค่าคลาวด์ใน .env แอปยังใช้ในเครื่องได้ครบ แต่ต้องไม่แสดงปุ่มที่ใช้ไม่ได้ */
export const cloudReady = url !== '' && key !== '';

export class CloudOffError extends Error {
  override name = 'CloudOffError';
}

/** Hermes ไม่มี Web Crypto ถ้าไม่เติม ไลบรารีจะใช้ Math.random ทำรหัสลับของการเข้าสู่ระบบ */
function addSecureCrypto(): void {
  const present = globalThis.crypto as Crypto | undefined;
  if (typeof present?.subtle?.digest === 'function' && typeof present.getRandomValues === 'function') return;
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {
      getRandomValues: Crypto.getRandomValues,
      randomUUID: Crypto.randomUUID,
      subtle: { digest: (_: string, data: BufferSource) => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data) },
    },
  });
}

const stateKey = (name: string) => `auth.${name}`;
const encryptedStorage = {
  getItem: async (name: string) => readState<string>(await database(), stateKey(name)),
  setItem: async (name: string, value: string) => writeState(await database(), stateKey(name), value),
  removeItem: async (name: string) => writeState(await database(), stateKey(name), null),
};

let client: SupabaseClient | null = null;

export function cloud(): SupabaseClient {
  if (!cloudReady) throw new CloudOffError();
  if (!client) {
    addSecureCrypto();
    client = createClient(url, key, {
      auth: { storage: encryptedStorage, flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }
  return client;
}

/** ใช้หลังลบทุกอย่างในเครื่อง session ที่ค้างในหน่วยความจำต้องหายไปด้วย */
export async function forgetClient(): Promise<void> {
  await client?.auth.dispose?.();
  client = null;
}
