// เบราว์เซอร์ไม่มี Keychain จึงเก็บความลับใน IndexedDB โดยเข้ารหัสด้วยกุญแจที่อ่านออกมาเป็นตัวเลขไม่ได้ (non-extractable)
// กันการคัดลอกค่าออกไปตรง ๆ แต่คนที่ใช้เบราว์เซอร์นี้ได้ก็เปิดแอปได้ ผู้ใช้จึงตั้งรหัสล็อกเพิ่มได้ใน ../key.web.ts
import { NoStorageError } from '../errors';

// ชื่อเดิมก่อนแอปเปลี่ยนชื่อเป็น isoop ถ้าเปลี่ยนตาม แอปจะหาข้อมูลเดิมไม่พบ
const DB = 'loop-health';
const STORE = 'secrets';
const DEVICE_KEY = 'device-key';

let opening: Promise<IDBDatabase> | null = null;

function store(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    if (!globalThis.indexedDB || !globalThis.crypto?.subtle) return reject(new NoStorageError('no indexedDB or WebCrypto'));
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      // อีกหน้าต่างกำลังล้างข้อมูล ต้องปล่อยเพื่อไม่ให้ค้าง
      request.result.onversionchange = () => {
        request.result.close();
        opening = null;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(new NoStorageError(request.error?.message));
  });
  opening.catch(() => (opening = null));
  return opening;
}

async function inStore<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await store()).transaction(STORE, mode, { durability: 'strict' });
  return new Promise((resolve, reject) => {
    const request = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? new Error('storage_failed'));
  });
}

export const readRaw = <T>(name: string): Promise<T | undefined> => inStore('readonly', (s) => s.get(name) as IDBRequest<T | undefined>);
export const saveRaw = async (name: string, value: unknown): Promise<void> => void (await inStore('readwrite', (s) => s.put(value, name)));
export const deleteRaw = async (name: string): Promise<void> => void (await inStore('readwrite', (s) => s.delete(name)));

export interface Sealed {
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
}

export async function seal(key: CryptoKey, bytes: BufferSource): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes) };
}
/** ผิดกุญแจหรือข้อมูลถูกแก้จะล้มเหลวเสมอ ไม่คืนค่าผิด */
export const unseal = ({ iv, data }: Sealed, key: CryptoKey): Promise<ArrayBuffer> => crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);

/** กุญแจของเบราว์เซอร์นี้ สร้างครั้งแรกแล้วใช้ตลอด */
export async function deviceKey(): Promise<CryptoKey> {
  const known = await readRaw<CryptoKey>(DEVICE_KEY);
  if (known) return known;
  await saveRaw(DEVICE_KEY, await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']));
  return (await readRaw<CryptoKey>(DEVICE_KEY))!;
}
