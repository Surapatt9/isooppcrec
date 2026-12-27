// ค่าเล็ก ๆ ที่ใช้เฉพาะในเครื่องนี้ เช่น เริ่มใช้งานครบหรือยัง และ session ของบัญชี อยู่ในฐานข้อมูลที่เข้ารหัส
import { toUtc } from '../engine/time';
import type { Db } from './open';

export async function readState<T>(db: Db, key: string): Promise<T | null> {
  const row = await db.get<{ value: string }>('SELECT value FROM local_state WHERE key = ?', [key]);
  return row ? (JSON.parse(row.value) as T) : null;
}

export async function writeState(db: Db, key: string, value: unknown): Promise<void> {
  if (value === null || value === undefined) {
    await db.run('DELETE FROM local_state WHERE key = ?', [key]);
    return;
  }
  await db.run(
    `INSERT INTO local_state (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, JSON.stringify(value), toUtc(Date.now())],
  );
}
