// ที่เก็บฐานข้อมูลในมือถือ: ไฟล์ SQLCipher ในโฟลเดอร์ส่วนตัวของแอป ฝั่งเบราว์เซอร์อยู่ใน storage.web.ts
import { File } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';

import { excludeFromBackup } from '../../modules/private-storage';
import { EncryptionMissingError } from './errors';

export type SqlValue = string | number | null;

/** คำสั่งพื้นฐานของการเชื่อมต่อเดียว ผู้เรียกต้องส่งทีละคำสั่ง */
export interface Engine {
  exec(sql: string): Promise<void>;
  /** คืนจำนวนแถวที่เปลี่ยน */
  run(sql: string, params: SqlValue[]): Promise<number>;
  all<Row>(sql: string, params: SqlValue[]): Promise<Row[]>;
  close(): Promise<void>;
}

// ชื่อเดิมก่อนแอปเปลี่ยนชื่อเป็น isoop ถ้าเปลี่ยนตาม แอปจะหาข้อมูลเดิมไม่พบ
const NAME = 'loop-health.db';
const databaseUri = () => {
  const directory = String(SQLite.defaultDatabaseDirectory).replace(/\/$/, '');
  return `${directory.startsWith('file://') ? '' : 'file://'}${directory}/${NAME}`;
};

/** มือถือเปิดแอปได้ชุดเดียว จึงไม่ต้องจองและไม่มีใครแย่งไป */
export const claimStorage = async (): Promise<void> => {};
export const takeOverStorage = async (): Promise<void> => {};
export const onStorageLost = (_listener: () => void): (() => void) => () => {};

export const storageExists = async (): Promise<boolean> => new File(databaseUri()).exists;

/** เปิดไฟล์และใส่กุญแจ ยังไม่รู้ว่ากุญแจถูกจนกว่าจะอ่านครั้งแรก */
export async function openStorage(key: string): Promise<Engine> {
  const native = await SQLite.openDatabaseAsync(NAME);
  try {
    const cipher = await native.getFirstAsync<{ cipher_version?: string }>('PRAGMA cipher_version');
    if (!cipher?.cipher_version) throw new EncryptionMissingError('SQLCipher is not in this build');
    await native.execAsync(`PRAGMA key = "x'${key}'"`);
  } catch (error) {
    await native.closeAsync().catch(() => undefined);
    throw error;
  }
  excludeFromBackup(databaseUri().replace(/\/[^/]+$/, ''));
  return {
    exec: (sql) => native.execAsync(sql),
    run: async (sql, params) => (await native.runAsync(sql, params)).changes,
    all: (sql, params) => native.getAllAsync(sql, params),
    close: () => native.closeAsync(),
  };
}

/** คำสั่งที่ต่างกันตามที่เก็บ รันหลังรู้ว่ากุญแจถูกแล้ว */
export const SETUP = 'PRAGMA journal_mode = WAL;';

export async function removeStorage(): Promise<void> {
  if (await storageExists()) await SQLite.deleteDatabaseAsync(NAME);
  for (const suffix of ['-wal', '-shm', '-journal']) {
    const rest = new File(databaseUri() + suffix);
    if (rest.exists) rest.delete();
  }
}
