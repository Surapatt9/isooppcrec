import { countRecords, markDeleted, readRecords } from '@/db/healthRecords';
import { rememberDevice } from '@/db/devices';
import { addDataRequest } from '@/db/consents';
import { database } from '@/db/open';
import { ingest } from '@/engine/ingest';
import type { Draft } from '@/engine/record';

import { freshAppWithConsent, manualDraft } from '../support/app';

let deviceId: string;
beforeEach(async () => {
  await freshAppWithConsent();
  deviceId = await rememberDevice(await database(), { adapter: 'test', advertisedName: 'TEST', hardwareIdHash: 'h' });
});

const slot = (minute: number, value: number, version = 1): Draft => ({
  ...manualDraft('heart_rate', value, 'bpm', new Date(Date.UTC(2026, 11, 20, 1, minute)).toISOString()),
  origin: 'device', deviceId, sourcePlatform: 'majdomo_loop', connectionMethod: 'ble_sdk', sourceVersion: version,
  dedupe: { kind: 'slot', slot: 0 }, details: { context: 'unknown' },
});
const all = async () => readRecords(await database(), { types: ['heart_rate'], order: 'asc' });

test('อ่านช่วงเดิมซ้ำกี่ครั้ง จำนวนก็ไม่เพิ่ม', async () => {
  const batch = Array.from({ length: 12 }, (_, i) => slot(i * 5, 60 + i));
  expect(await ingest(batch)).toMatchObject({ received: 12, inserted: 12, duplicate: 0 });
  expect(await ingest(batch)).toMatchObject({ received: 12, inserted: 0, duplicate: 12 });
  expect(await ingest([...batch, slot(60, 80)])).toMatchObject({ inserted: 1, duplicate: 12 });
  expect(await countRecords(await database(), { types: ['heart_rate'] })).toBe(13);
});

test('รายการซ้ำในชุดเดียวกันถูกบันทึกครั้งเดียว', async () => {
  expect(await ingest([slot(0, 60), slot(0, 60)])).toMatchObject({ inserted: 1, duplicate: 1 });
});

test('เวอร์ชันใหม่กว่าทับของเดิมได้ เวอร์ชันเก่าทับไม่ได้', async () => {
  await ingest([slot(0, 60, 1)]);
  expect(await ingest([slot(0, 66, 2)])).toMatchObject({ updated: 1 });
  expect(await ingest([slot(0, 50, 1)])).toMatchObject({ duplicate: 1 });
  const [record, ...rest] = await all();
  expect(record).toMatchObject({ value: 66, sourceVersion: 2 });
  expect(rest).toHaveLength(0);
});

test('รายการที่ผู้ใช้ลบแล้วไม่กลับมาเมื่ออ่านซ้ำ', async () => {
  const { ids } = await ingest([slot(0, 60)]);
  await markDeleted(await database(), 'heart_rate', ids[0]!, new Date().toISOString());
  expect(await ingest([slot(0, 61, 9)])).toMatchObject({ duplicate: 1 });
  expect(await all()).toHaveLength(0);
});

test('ช่วงที่ผู้ใช้สั่งลบไม่ถูกนำกลับมาจากสายรัด แต่กรอกใหม่เองได้', async () => {
  await addDataRequest(await database(), 'delete_type', { types: ['heart_rate'], from: null, to: null });
  const result = await ingest([slot(0, 60), { ...manualDraft('heart_rate', 62, 'bpm', '2026-12-20T01:00:00.000Z'), details: { context: 'rest' } }]);
  expect(result.rejected).toEqual([{ index: 0, reason: 'erased_by_user' }]);
  expect(result.inserted).toBe(1);
});

test('บันทึกทั้งชุดหรือไม่บันทึกเลย', async () => {
  const db = await database();
  await db.exec("CREATE TRIGGER stop BEFORE INSERT ON heart_rate_records WHEN NEW.value = 99 BEGIN SELECT RAISE(ABORT, 'stop'); END");
  await expect(ingest([slot(0, 60), slot(5, 99)])).rejects.toThrow('stop');
  expect(await all()).toHaveLength(0);
});
