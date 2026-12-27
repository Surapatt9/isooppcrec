// ไฟล์สำรองทั้งแอป เปิดได้ด้วยรหัสที่ผู้ใช้ตั้งเท่านั้น แอปไม่เก็บรหัสนี้ไว้ที่ใด
import { BackupError, inspectBackup, restoreBackup, writeBackup, type BackupInfo } from '../db/backup';
import { notifyAll } from '../db/changes';
import { addDataRequest } from '../db/consents';
import { database } from '../db/open';
import { forgetFile, newBackup, pickFile, withFile } from './backupStore';
import { exportName, type MadeFile } from './share';

export { BackupError, type BackupInfo, type BackupProblem } from '../db/backup';

export const PASSPHRASE_MIN = 12;
/** แป้นพิมพ์ต่างเครื่องเรียงสระและวรรณยุกต์ไทยไม่เหมือนกัน จึงทำให้เป็นแบบเดียวก่อนใช้ */
const same = (passphrase: string) => passphrase.normalize('NFC');

const PLAIN_SQLITE = 'SQLite format 3';
/** ตรวจว่าไฟล์เข้ารหัสจริงก่อนส่งออกจากแอป */
const isEncrypted = (head: Uint8Array) => String.fromCharCode(...head.slice(0, PLAIN_SQLITE.length)) !== PLAIN_SQLITE;

export async function makeBackup(passphrase: string): Promise<MadeFile> {
  if ([...passphrase].length < PASSPHRASE_MIN) throw new Error('passphrase_too_short');
  const db = await database();
  const backup = await newBackup(exportName('backup', 'isoop'));
  await writeBackup(db, backup.path, same(passphrase));
  // เปิดไฟล์ที่เพิ่งเขียนด้วยรหัสเดิมให้ได้ก่อนส่งให้ผู้ใช้ ไฟล์สำรองที่กู้ไม่ได้แย่กว่าไม่มีไฟล์
  await inspectBackup(db, backup.path, same(passphrase));
  const file = await backup.finish(isEncrypted);
  if (!file) throw new Error('backup_not_encrypted');
  await addDataRequest(db, 'export');
  return file;
}

/** คืน null เมื่อผู้ใช้ปิดหน้าเลือกไฟล์ */
export const pickBackup = pickFile;

export async function readBackupInfo(file: MadeFile, passphrase: string): Promise<BackupInfo> {
  const db = await database();
  return withFile(file, (path) => inspectBackup(db, path, same(passphrase)));
}

/** แทนที่ข้อมูลทั้งหมดในเครื่องนี้ ต้องถามผู้ใช้ก่อนเรียก */
export async function restoreFrom(file: MadeFile, passphrase: string): Promise<BackupInfo> {
  const db = await database();
  const info = await withFile(file, (path) => restoreBackup(db, path, same(passphrase)));
  forgetFile(file);
  notifyAll();
  return info;
}
export const isBackupError = (error: unknown): error is BackupError => error instanceof BackupError;
