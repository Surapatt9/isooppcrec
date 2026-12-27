// ตัวแทน expo-sqlite สำหรับการทดสอบ: ใช้ SQLite จริงที่เข้ารหัสแบบ SQLCipher 4 และเขียนลงไฟล์จริง
import fs from 'fs';
import path from 'path';

import { TEST_ROOT } from './files';
const Sqlite = require('better-sqlite3-multiple-ciphers');

export const defaultDatabaseDirectory = path.join(TEST_ROOT, 'SQLite');

/** ตั้งเป็น false เพื่อจำลองชุด build ที่ลืมเปิด SQLCipher */
export const build = { hasSqlCipher: true };

class Database {
  constructor(private readonly db: any) {}

  async execAsync(sql: string) {
    this.db.exec(sql);
  }
  async runAsync(sql: string, params: unknown[] = []) {
    const statement = this.db.prepare(sql);
    if (statement.reader) return statement.all(params), { changes: 0, lastInsertRowId: 0 };
    const { changes, lastInsertRowid } = statement.run(params);
    return { changes, lastInsertRowId: Number(lastInsertRowid) };
  }
  async getAllAsync(sql: string, params: unknown[] = []) {
    // SQLCipher ตอบเลขเวอร์ชัน ส่วน SQLite ธรรมดาไม่ตอบอะไรเลยและไม่แจ้งข้อผิดพลาด
    if (/^PRAGMA cipher_version$/i.test(sql)) return build.hasSqlCipher ? [{ cipher_version: '4 (test)' }] : [];
    return this.db.prepare(sql).all(params);
  }
  async getFirstAsync(sql: string, params: unknown[] = []) {
    return (await this.getAllAsync(sql, params))[0] ?? null;
  }
  async withTransactionAsync(task: () => Promise<void>) {
    this.db.exec('BEGIN');
    try {
      await task();
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  async closeAsync() {
    this.db.close();
  }
}

export async function openDatabaseAsync(name: string) {
  fs.mkdirSync(defaultDatabaseDirectory, { recursive: true });
  const db = new Sqlite(path.join(defaultDatabaseDirectory, name));
  db.pragma("cipher='sqlcipher'");
  db.pragma('legacy=4');
  return new Database(db);
}

export async function deleteDatabaseAsync(name: string) {
  fs.rmSync(path.join(defaultDatabaseDirectory, name));
}
