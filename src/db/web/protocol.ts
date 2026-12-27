// ข้อความระหว่างหน้าเว็บกับ worker ที่ถือฐานข้อมูล
import type { SqlValue } from '../storage';

export interface Commands {
  /** เปิดที่เก็บบนดิสก์ บอกว่ามีฐานข้อมูลอยู่แล้วหรือไม่ */
  start(): boolean;
  open(key: string): void;
  exec(sql: string): void;
  run(sql: string, params: SqlValue[]): number;
  all(sql: string, params: SqlValue[]): unknown[];
  close(): void;
  /** ลบโฟลเดอร์ฐานข้อมูลทั้งหมด */
  remove(): void;
  put(path: string, bytes: Uint8Array<ArrayBuffer>): void;
  /** คืนเนื้อไฟล์แล้วลบออกจากหน่วยความจำ */
  take(path: string): Uint8Array<ArrayBuffer> | null;
}

export type Request = { [K in keyof Commands]: { id: number; name: K; args: Parameters<Commands[K]> } }[keyof Commands];
export type Failure = 'busy' | 'unsupported' | 'not_encrypted' | 'sql';
export type Reply = { id: number; ok: true; value: unknown } | { id: number; ok: false; failure: Failure; message: string };
