// คัดลอกข้อมูลผู้ใช้ลงไฟล์ฐานข้อมูลอีกไฟล์ที่เข้ารหัสด้วยรหัสของผู้ใช้ และนำกลับมา
// SQLCipher สร้างกุญแจจากรหัสให้เอง (PBKDF2-HMAC-SHA512 256,000 รอบ) แอปจึงไม่ต้องคิดรูปแบบไฟล์เข้ารหัสเอง
import { toUtc, type IsoUtc } from '../engine/time';
import { SCHEMA_VERSION } from './migrate';
import { LOCAL_ONLY_TABLES } from './migrations/0001_init';
import type { Db } from './open';

const FORMAT = 1;
/** สถานะของเครื่องเดิมหรือของบัญชี ไม่มีประโยชน์บนเครื่องใหม่และไม่ควรออกจากเครื่อง */
const NOT_IN_BACKUP = new Set<string>([...LOCAL_ONLY_TABLES, 'device_connections', 'platform_connections', 'export_links', 'strava_activity_cache']);

export type BackupProblem = 'wrong_password' | 'not_a_backup' | 'newer_app';
export class BackupError extends Error {
  override name = 'BackupError';
  constructor(readonly problem: BackupProblem) {
    super(problem);
  }
}

export interface BackupInfo {
  createdAt: IsoUtc;
  records: number;
}

async function tables(db: Db): Promise<{ name: string; sql: string }[]> {
  const rows = await db.all<{ name: string; sql: string }>(
    "SELECT name, sql FROM main.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
  );
  return rows.filter((t) => !NOT_IN_BACKUP.has(t.name));
}

/** งานอื่นใช้ฐานข้อมูลต่อได้ระหว่างนี้ ไฟล์สำรองเป็นฐานข้อมูลแยกในชื่อ backup */
async function attached<Result>(db: Db, path: string, passphrase: string, work: () => Promise<Result>): Promise<Result> {
  try {
    await db.run('ATTACH DATABASE ? AS backup KEY ?', [path, passphrase]);
    await db.get('SELECT count(*) AS n FROM backup.sqlite_master');
  } catch {
    await db.exec('DETACH DATABASE backup').catch(() => undefined);
    throw new BackupError('wrong_password');
  }
  try {
    return await work();
  } finally {
    await db.exec('DETACH DATABASE backup');
  }
}

export async function writeBackup(db: Db, path: string, passphrase: string): Promise<void> {
  const list = await tables(db);
  await attached(db, path, passphrase, () =>
    db.transaction(async (tx) => {
      await tx.exec('CREATE TABLE backup.backup_info (format INTEGER, schema_version INTEGER, created_at TEXT)');
      await tx.run('INSERT INTO backup.backup_info VALUES (?, ?, ?)', [FORMAT, SCHEMA_VERSION, toUtc(Date.now())]);
      // เก็บเป็นตารางเปล่าไม่มีเงื่อนไข ข้อมูลจะถูกตรวจด้วยเงื่อนไขของแอปอีกครั้งตอนนำกลับ
      for (const { name } of list) await tx.exec(`CREATE TABLE backup.${name} AS SELECT * FROM main.${name}`);
    }),
  );
}

async function check(db: Db): Promise<BackupInfo> {
  const info = await db
    .get<{ format: number; schema_version: number; created_at: string }>('SELECT * FROM backup.backup_info')
    .catch(() => null);
  if (!info) throw new BackupError('not_a_backup');
  if (info.format > FORMAT || info.schema_version > SCHEMA_VERSION) throw new BackupError('newer_app');
  const [checked] = await db.all<{ quick_check: string }>('PRAGMA backup.quick_check(1)');
  if (checked?.quick_check !== 'ok') throw new BackupError('wrong_password');
  let records = 0;
  for (const { name } of await tables(db)) {
    if (!name.endsWith('_records') && name !== 'body_metrics') continue;
    records += (await db.get<{ n: number }>(`SELECT count(*) AS n FROM backup.${name} WHERE deleted_at IS NULL`))!.n;
  }
  return { createdAt: info.created_at, records };
}

export const inspectBackup = (db: Db, path: string, passphrase: string): Promise<BackupInfo> => attached(db, path, passphrase, () => check(db));

/** แทนที่ข้อมูลทั้งหมดในเครื่องด้วยข้อมูลในไฟล์ ถ้าผิดพลาดกลางทาง ข้อมูลเดิมอยู่ครบ */
export async function restoreBackup(db: Db, path: string, passphrase: string): Promise<BackupInfo> {
  return attached(db, path, passphrase, async () => {
    const info = await check(db);
    await db.transaction(async (tx) => {
      const list = await tables(tx);
      // กฎห้ามแก้ประวัติความยินยอมมีไว้กันการแก้ย้อนหลัง ไม่ใช่กันการย้ายทั้งชุด จึงถอดชั่วคราวภายใน transaction นี้
      const triggers = await tx.all<{ name: string; sql: string }>("SELECT name, sql FROM main.sqlite_master WHERE type = 'trigger'");
      await tx.exec('PRAGMA defer_foreign_keys = ON');
      for (const { name } of triggers) await tx.exec(`DROP TRIGGER main.${name}`);
      for (const name of NOT_IN_BACKUP) {
        // การตั้งค่าเฉพาะเครื่องนี้ เช่น ล็อกแอป คงเดิม
        if (name !== 'local_state') await tx.exec(`DELETE FROM main.${name}`);
      }
      for (const { name } of [...list].reverse()) await tx.exec(`DELETE FROM main.${name}`);
      for (const { name } of list) {
        const saved = await tx.all<{ name: string }>('SELECT name FROM pragma_table_info(?, ?)', [name, 'backup']);
        if (!saved.length) continue; // ตารางที่เพิ่มหลังจากวันที่สำรอง
        const own = new Set((await tx.all<{ name: string }>('SELECT name FROM pragma_table_info(?, ?)', [name, 'main'])).map((c) => c.name));
        const columns = saved.map((c) => c.name).filter((c) => own.has(c)).join(', ');
        await tx.exec(`INSERT INTO main.${name} (${columns}) SELECT ${columns} FROM backup.${name}`);
      }
      // เครื่องนี้ยังไม่ได้เข้าบัญชี ผู้ใช้เปิดคลาวด์เองอีกครั้ง
      await tx.exec('UPDATE main.user_preferences SET cloud_sync_enabled = 0');
      // ตำแหน่งที่เคยซิงก์ถึงใช้กับข้อมูลชุดเดิมเท่านั้น เปิดคลาวด์อีกครั้งต้องเทียบใหม่ทั้งหมด
      await tx.exec("DELETE FROM main.local_state WHERE key = 'cloud.link'");
      for (const { sql } of triggers) await tx.exec(sql);
    });
    return info;
  });
}
