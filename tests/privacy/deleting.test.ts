import fs from 'fs';

import { consentHistory } from '@/db/consents';
import { listDevices, logConnection, rememberDevice } from '@/db/devices';
import { readRecords } from '@/db/healthRecords';
import { database } from '@/db/open';
import { savePreferences } from '@/db/profile';
import { pendingItems } from '@/db/syncLog';
import { ingest } from '@/engine/ingest';
import type { DataType } from '@/engine/record';
import { toUtc } from '@/engine/time';
import { countToErase, deleteEntry, eraseByKind, eraseEverything, undoDelete } from '@/privacy/deleteData';
import { runRetention } from '@/privacy/retention';

import { freshAppWithConsent, manualDraft } from '../support/app';
import { TEST_ROOT } from '../support/files';
import { items } from '../support/secureStore';

const DAY = 86_400_000;
const ago = (days: number) => toUtc(Date.now() - days * DAY);
const all = async (...types: DataType[]) => (await readRecords(await database(), { types })).length;

describe('ลบข้อมูล', () => {
  beforeEach(freshAppWithConsent);

  it('ลบหนึ่งรายการแล้วเลิกทำได้ และค่าหายจริงเมื่อครบ 30 วัน', async () => {
    const { ids } = await ingest([manualDraft('weight', 65, 'kg', ago(1)), manualDraft('weight', 66, 'kg', ago(2))]);
    await deleteEntry('weight', ids[0]!);
    expect(await all('weight')).toBe(1);
    await undoDelete('weight', ids[0]!);
    expect(await all('weight')).toBe(2);

    await deleteEntry('weight', ids[0]!);
    const db = await database();
    const rows = async () => (await db.get<{ n: number }>('SELECT count(*) AS n FROM body_metrics'))!.n;
    await runRetention(Date.now() + 29 * DAY);
    expect(await rows()).toBe(2);
    await runRetention(Date.now() + 31 * DAY);
    expect(await rows()).toBe(1);
  });

  it('ลบตามชนิดและช่วงเวลา นับให้ดูก่อน และไม่แตะชนิดอื่น', async () => {
    await ingest([
      manualDraft('weight', 65, 'kg', ago(1)), manualDraft('weight', 66, 'kg', ago(60)),
      manualDraft('blood_glucose', 95, 'mg/dL', ago(1), { details: { meal_context: 'fasting', specimen: 'capillary_blood' } }),
    ]);
    const choice = { kinds: ['body'], days: 30 } as const;
    expect(await countToErase(choice)).toBe(1);
    expect(await eraseByKind(choice)).toBe(1);
    expect(await all('weight')).toBe(1);
    expect(await all('blood_glucose')).toBe(1);
  });

  it('ค่าจากแพลตฟอร์มที่ผู้ใช้สั่งลบไม่กลับมาเมื่ออ่านย้อนหลัง', async () => {
    const steps = manualDraft('steps', 900, 'count', ago(3), {
      end: { utc: ago(2.9) }, origin: 'platform', sourcePlatform: 'health_connect', connectionMethod: 'health_connect', sourceRecordId: 'x1',
      dedupe: { kind: 'platform', sourceRecordId: 'x1' },
    });
    expect((await ingest([steps])).inserted).toBe(1);
    await eraseByKind({ kinds: ['activity'], days: null });
    expect(await ingest([steps])).toMatchObject({ inserted: 0, rejected: [{ reason: 'erased_by_user' }] });
  });

  it('เปิดคลาวด์อยู่ คำสั่งลบเข้าคิวเพื่อให้คลาวด์ลบตาม', async () => {
    const db = await database();
    await ingest([manualDraft('weight', 65, 'kg', ago(1))]);
    await savePreferences(db, { cloudSync: true });
    await eraseByKind({ kinds: ['body'], days: null });
    expect(await pendingItems(db, 'cloud', 10)).toMatchObject([{ table: 'body_metrics', operation: 'delete' }]);
  });

  it('ประวัติการเชื่อมต่อเกิน 30 วันถูกลบเอง วันละครั้ง', async () => {
    const db = await database();
    const id = await rememberDevice(db, { adapter: 'inspector', advertisedName: 'LOOP', hardwareIdHash: 'h' });
    await logConnection(db, id, 'Ready', null, -60);
    const count = async () => (await db.get<{ n: number }>('SELECT count(*) AS n FROM device_connections'))!.n;
    expect(await runRetention()).toBe(true);
    expect(await runRetention()).toBe(false);
    expect(await count()).toBe(1);
    expect(await runRetention(Date.now() + 31 * DAY)).toBe(true);
    expect(await count()).toBe(0);
    expect(await listDevices(db)).toHaveLength(1);
  });

  it('ลบทั้งหมดแล้วไม่เหลือไฟล์ข้อมูล กุญแจ หรือไฟล์ส่งออก และเริ่มใหม่ได้', async () => {
    await ingest([manualDraft('weight', 65, 'kg', ago(1))]);
    const keyBefore = [...items.values()];
    await eraseEverything();
    expect(items.size).toBe(0);
    const left = (fs.readdirSync(TEST_ROOT, { recursive: true, withFileTypes: true }) as fs.Dirent[]).filter((f) => f.isFile());
    expect(left).toEqual([]);
    expect(await all('weight')).toBe(0);
    expect(await consentHistory(await database())).toEqual([]);
    expect([...items.values()]).not.toEqual(keyBefore);
  });
});
