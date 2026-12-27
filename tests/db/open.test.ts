import fs from 'fs';
import { join } from 'path';

import { closeDatabase, database, destroyDatabase, EncryptionMissingError, KeyLostError } from '@/db/open';
import { NewerDatabaseError } from '@/db/migrate';
import { ownerId } from '@/db/profile';
import { ingest } from '@/engine/ingest';

import { freshAppWithConsent, freshInstall, manualDraft } from '../support/app';
import { items, usedOptions } from '../support/secureStore';
import { build, defaultDatabaseDirectory } from '../support/sqlite';

beforeEach(freshInstall);

const path = () => join(defaultDatabaseDirectory, 'loop-health.db');

test('ไม่ยอมเปิดเมื่อชุด build ไม่มีการเข้ารหัส', async () => {
  build.hasSqlCipher = false;
  await expect(database()).rejects.toThrow(EncryptionMissingError);
  // ยังไม่มีอะไรถูกเขียนลงไฟล์
  expect(fs.existsSync(path()) ? fs.statSync(path()).size : 0).toBe(0);
});

test('ไฟล์ที่ได้อ่านไม่ออกถ้าไม่มีกุญแจ และกุญแจไม่ย้ายไปเครื่องอื่น', async () => {
  await freshAppWithConsent();
  await ingest([manualDraft('weight', 64.2, 'kg', '2026-12-20T00:15:00.000Z', { sourceApp: 'SECRET-MARKER' })]);
  await closeDatabase();
  const file = fs.readFileSync(path());
  expect(file.length).toBeGreaterThan(4096);
  expect(file.includes('SQLite format 3')).toBe(false);
  expect(file.includes('SECRET-MARKER')).toBe(false);
  expect(file.includes('weight')).toBe(false);
  // 1 คือ AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY ในตัวแทนที่ใช้ทดสอบ
  expect(usedOptions.at(-1)).toEqual({ keychainAccessible: 1 });
});

test('เปิดครั้งต่อไปด้วยกุญแจเดิมแล้วข้อมูลยังอยู่', async () => {
  const owner = await ownerId(await database());
  await closeDatabase();
  expect(await ownerId(await database())).toBe(owner);
});

test('กุญแจหายหรือผิด: บอกตรง ๆ และไม่สร้างฐานข้อมูลทับของเดิม', async () => {
  await ownerId(await database());
  await closeDatabase();
  const before = fs.readFileSync(path());
  const [name, key] = [...items][0]!;

  items.clear();
  await expect(database()).rejects.toThrow(KeyLostError);
  items.set(name, 'ab'.repeat(32));
  await expect(database()).rejects.toThrow(KeyLostError);
  expect(fs.readFileSync(path()).equals(before)).toBe(true);

  items.set(name, key);
  await expect(database()).resolves.toBeDefined();
});

test('ฐานข้อมูลจากแอปรุ่นใหม่กว่าไม่ถูกแตะ', async () => {
  await (await database()).exec('PRAGMA user_version = 99');
  await closeDatabase();
  await expect(database()).rejects.toThrow(NewerDatabaseError);
});

test('ลบทั้งหมดแล้วไม่เหลือทั้งไฟล์และกุญแจ', async () => {
  await database();
  await destroyDatabase();
  expect(fs.readdirSync(path().replace(/\/[^/]+$/, ''))).toEqual([]);
  expect(items.size).toBe(0);
});

test('งานที่แทรกเข้ามาไม่ปนกับ transaction ที่กำลังทำ', async () => {
  const db = await database();
  await db.exec('CREATE TABLE t (v TEXT)');
  const failing = db.transaction(async (tx) => {
    await tx.run("INSERT INTO t VALUES ('inside')");
    await new Promise((r) => setTimeout(r, 20));
    throw new Error('undo');
  });
  const outside = db.run("INSERT INTO t VALUES ('outside')");
  await expect(failing).rejects.toThrow('undo');
  await outside;
  expect(await db.all('SELECT v FROM t')).toEqual([{ v: 'outside' }]);
});
