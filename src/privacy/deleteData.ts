// ลบข้อมูลในมือถือ: ทีละรายการ ตามชนิดและช่วงเวลา หรือทั้งหมด ส่วนการลบบัญชีบนคลาวด์อยู่ใน src/cloud/deleteAccount.ts
import { notifyChanged } from '../db/changes';
import { addDataRequest } from '../db/consents';
import { countRecords, eraseRecords, markDeleted, restoreDeleted } from '../db/healthRecords';
import { database, destroyDatabase, type Db } from '../db/open';
import { readPreferences } from '../db/profile';
import { enqueue } from '../db/syncLog';
import { engine } from '../devices/MajdomoLoopBluetoothEngine';
import { pairedDevices, unpair } from '../devices/deviceManager';
import { KINDS, tableOf, type DataType, type Kind } from '../engine/record';
import { toUtc, type IsoUtc } from '../engine/time';
import { clearExports } from '../reports/share';

const DAY = 86_400_000;

async function tellCloud(db: Db, items: { table: string; recordId: string }[], operation: 'delete' | 'upsert'): Promise<void> {
  if ((await readPreferences(db)).cloudSync) await enqueue(db, 'cloud', items.map((i) => ({ ...i, operation })));
}

/** ลบหนึ่งรายการแบบเลิกทำได้ ค่าจริงถูกลบถาวรเมื่อครบ 30 วัน */
export async function deleteEntry(dataType: DataType, id: string): Promise<void> {
  const db = await database();
  await db.transaction(async (tx) => {
    await markDeleted(tx, dataType, id, toUtc(Date.now()));
    await tellCloud(tx, [{ table: tableOf(dataType), recordId: id }], 'delete');
  });
  notifyChanged([tableOf(dataType)]);
}

export async function undoDelete(dataType: DataType, id: string): Promise<void> {
  const db = await database();
  await db.transaction(async (tx) => {
    await restoreDeleted(tx, dataType, id, toUtc(Date.now()));
    await tellCloud(tx, [{ table: tableOf(dataType), recordId: id }], 'upsert');
  });
  notifyChanged([tableOf(dataType)]);
}

export interface EraseChoice {
  kinds: readonly Kind[];
  /** null คือทุกช่วงเวลา */
  days: number | null;
}

/** คะแนนคิดจากค่าเหล่านี้ ลบต้นทางแล้วต้องลบคะแนนด้วย มิฉะนั้นยังเดาค่าเดิมได้ */
const SCORED_FROM: readonly Kind[] = ['heart', 'hrv', 'sleep', 'activity'];

function range({ kinds, days }: EraseChoice): { types: DataType[]; from?: IsoUtc } {
  const all = kinds.some((k) => SCORED_FROM.includes(k)) ? [...new Set<Kind>([...kinds, 'scores'])] : kinds;
  return { types: all.flatMap((k) => [...KINDS[k]] as DataType[]), from: days === null ? undefined : toUtc(Date.now() - days * DAY) };
}

export async function countToErase(choice: EraseChoice): Promise<number> {
  return countRecords(await database(), range(choice));
}

/** ลบถาวร และจำช่วงที่ลบไว้เพื่อไม่ให้การซิงก์ครั้งต่อไปนำกลับมา */
export async function eraseByKind(choice: EraseChoice): Promise<number> {
  const db = await database();
  const { types, from } = range(choice);
  const erased = await db.transaction(async (tx) => {
    const rows = await eraseRecords(tx, { types, from });
    await tellCloud(tx, rows.map((r) => ({ table: r.table, recordId: r.id })), 'delete');
    await addDataRequest(tx, 'delete_type', { types, from: from ?? null, to: toUtc(Date.now()) });
    return rows.length;
  });
  notifyChanged([...new Set(types.map(tableOf)), 'data_requests']);
  return erased;
}

/** ลบทุกอย่างออกจากมือถือเครื่องนี้: ฐานข้อมูล กุญแจ รหัสสายรัด และไฟล์ที่เตรียมส่งออก */
export async function eraseEverything(): Promise<void> {
  await engine.cancel();
  // ฐานข้อมูลอาจเปิดไม่ได้ เช่น กุญแจหาย แต่ผู้ใช้ต้องล้างแล้วเริ่มใหม่ได้
  for (const device of await pairedDevices().catch(() => [])) await unpair(device.id);
  clearExports();
  await destroyDatabase();
}
