// สำรองข้อมูลขึ้นคลาวด์และรับข้อมูลจากเครื่องอื่นของผู้ใช้คนเดียวกัน ทำงานเฉพาะเมื่อยินยอมทั้งสองข้อและเปิดไว้
// ลำดับ: ความยินยอม → โปรไฟล์ → คำสั่งลบ → รับระเบียน → ส่งระเบียน รับก่อนส่งเพื่อให้ทุกเครื่องใช้รหัสระเบียนเดียวกัน
import { notifyAll, notifyChanged, onChange } from '../db/changes';
import { consentHistory, knownRequests, saveRequest, type StoredRequest } from '../db/consents';
import { eraseRecords, idsOf, markSyncStatus, recordsToSend, sleepStages } from '../db/healthRecords';
import { readState, writeState } from '../db/localState';
import { database, type Db } from '../db/open';
import { DEFAULTS, ownerId, readPreferences, readProfile, savePreferences, saveProfile, updatedAt } from '../db/profile';
import { clearQueue, enqueue, finishRun, lastRun, markFailed, markSent, pendingCount, pendingItems, startRun, type QueueItem, type SyncRun } from '../db/syncLog';
import { acceptFromCloud } from '../engine/ingest';
import { RECORD_TABLES, type HealthRecord, type RecordTable } from '../engine/record';
import { toUtc, type IsoUtc } from '../engine/time';
import { isAllowed, onWithdraw, requireConsent, type Purpose } from '../privacy/consents';
import { cloud, cloudReady } from './client';
import { CloudError, orThrow, problemOf, type CloudProblem } from './problems';
import { fromRow, toRow, type CloudRow } from './rows';
import { signedInUser } from './session';

const NEEDED: Purpose[] = ['cloud_sync', 'cross_border_transfer'];
const TARGET = 'cloud';
const SEND_BATCH = 100;
const PAGE = 500;
/** รายการจากอีกเครื่องอาจบันทึกเสร็จช้ากว่าเวลาที่ประทับไว้ จึงอ่านย้อนทับกันเล็กน้อย การรับซ้ำไม่มีผล */
const OVERLAP = 5 * 60_000;
const DAY = 86_400_000;

/** สิ่งที่เครื่องนี้เคยคุยกับบัญชีใดไว้ถึงไหน เปลี่ยนบัญชีแล้วต้องเริ่มใหม่ทั้งหมด */
interface Link {
  userId: string;
  cursors: Partial<Record<RecordTable, IsoUtc>>;
  consentsUntil: IsoUtc | null;
  profileMerged: boolean;
  purgedAt: number;
}
const LINK = 'cloud.link';

export interface CloudState {
  configured: boolean;
  enabled: boolean;
  running: boolean;
  waiting: number;
  lastRun: SyncRun | null;
  problem: CloudProblem | null;
}

let running: Promise<CloudProblem | null> | null = null;
let problem: CloudProblem | null = null;

export async function cloudState(): Promise<CloudState> {
  const db = await database();
  return {
    configured: cloudReady,
    enabled: (await readPreferences(db)).cloudSync,
    running: !!running,
    waiting: await pendingCount(db, TARGET),
    lastRun: await lastRun(db, TARGET),
    problem,
  };
}

async function queueEverything(db: Db): Promise<void> {
  for (const table of RECORD_TABLES) {
    await enqueue(db, TARGET, (await idsOf(db, table)).map((recordId) => ({ table, recordId, operation: 'upsert' })));
  }
}

export async function enableCloud(): Promise<CloudProblem | null> {
  const db = await database();
  await requireConsent(NEEDED, db);
  await savePreferences(db, { cloudSync: true });
  await queueEverything(db);
  notifyChanged(['user_preferences']);
  return syncNow('manual');
}

async function stop(db: Db): Promise<void> {
  await savePreferences(db, { cloudSync: false });
  await clearQueue(db, TARGET);
  problem = null;
  notifyChanged(['user_preferences', 'sync_history']);
}

/** ลบสำเนาบนคลาวด์ ทำได้หลังถอนความยินยอมแล้วด้วย เพราะเป็นการลบ ไม่ใช่การส่งข้อมูล */
export async function eraseCloudCopy(): Promise<void> {
  await signedInUser();
  orThrow(await cloud().rpc('erase_cloud_copy'));
  const db = await database();
  await stop(db);
  await writeState(db, LINK, null);
}

onWithdraw(async (purpose) => {
  if (!NEEDED.includes(purpose)) return;
  const db = await database();
  if (!(await readPreferences(db)).cloudSync) return;
  await stop(db);
  // เซิร์ฟเวอร์ต้องรู้ว่าถอนแล้ว จึงจะปฏิเสธเครื่องอื่นที่ยังเปิดไว้ ส่งเฉพาะชื่อข้อและเวลา ไม่มีข้อมูลสุขภาพ
  void tellWithdrawal().catch(() => undefined);
});

async function tellWithdrawal(): Promise<void> {
  const db = await database();
  const link = await readState<Link>(db, LINK);
  if (link && (await signedInUser()) === link.userId) await sendConsents(db, link);
}

/** คืนรหัสปัญหา หรือ null เมื่อสำเร็จ เรียกซ้ำระหว่างทำงานจะได้ผลของรอบเดิม */
export function syncNow(trigger: 'manual' | 'auto'): Promise<CloudProblem | null> {
  running ??= run(trigger).finally(() => {
    running = null;
    notifyChanged(['sync_history']);
  });
  return running;
}

async function run(trigger: 'manual' | 'auto'): Promise<CloudProblem | null> {
  const db = await database();
  if (!(await readPreferences(db)).cloudSync) return null;
  notifyChanged(['sync_history']);
  const id = await startRun(db, TARGET, 'export', trigger);
  const count = { received: 0, inserted: 0, duplicate: 0, rejected: 0 };
  try {
    await requireConsent(NEEDED, db);
    const link = await linkTo(db, await signedInUser());
    await sendConsents(db, link);
    await exchangeProfile(db, link);
    await exchangeRequests(db);
    await receive(db, link, count);
    count.rejected = await send(db);
    if (Date.now() - link.purgedAt > DAY) {
      orThrow(await cloud().rpc('purge_deleted_records'));
      await writeState(db, LINK, { ...link, purgedAt: Date.now() });
    }
    problem = count.rejected ? 'server' : null;
    await finishRun(db, id, { status: count.rejected ? 'partial' : 'success', errorCode: problem ?? undefined, ...count });
  } catch (error) {
    problem = problemOf(error);
    await finishRun(db, id, { status: 'failed', errorCode: problem, ...count });
  }
  return problem;
}

async function linkTo(db: Db, userId: string): Promise<Link> {
  const known = await readState<Link>(db, LINK);
  if (known?.userId === userId) return known;
  const link: Link = { userId, cursors: {}, consentsUntil: null, profileMerged: false, purgedAt: 0 };
  await queueEverything(db);
  await writeState(db, LINK, link);
  return link;
}

async function sendConsents(db: Db, link: Link): Promise<void> {
  const entries = (await consentHistory(db)).filter((c) => !link.consentsUntil || c.recordedAt >= link.consentsUntil);
  if (!entries.length) return;
  const rows = entries.map((c) => ({
    id: c.id, user_id: link.userId, purpose: c.purpose, policy_version: c.policyVersion, granted: c.granted, recorded_at: c.recordedAt,
  }));
  orThrow(await cloud().from('consents').upsert(rows, { onConflict: 'id', ignoreDuplicates: true }));
  link.consentsUntil = entries[0]!.recordedAt;
  await writeState(db, LINK, link);
}

/** ค่าที่แก้ล่าสุดชนะ ครั้งแรกของเครื่องใหม่ใช้ค่าบนคลาวด์ก่อน และเติมช่องที่คลาวด์ยังว่างด้วยค่าในเครื่อง */
async function exchangeProfile(db: Db, link: Link): Promise<void> {
  const remote = orThrow(
    await cloud().from('user_profiles').select('display_name, birth_year, sex_for_calculation, height_cm, timezone, updated_at').single(),
  );
  const remoteTastes = orThrow(await cloud().from('user_preferences').select('goals, display, source_priority, updated_at').single());
  const local = await updatedAt(db);
  const first = !link.profileMerged;

  if (first || toUtc(Date.parse(remote.updated_at)) > local.profile) {
    const mine = await readProfile(db);
    await saveProfile(db, {
      displayName: remote.display_name ?? mine.displayName,
      birthYear: remote.birth_year ?? mine.birthYear,
      sex: remote.sex_for_calculation ?? mine.sex,
      heightCm: remote.height_cm ?? mine.heightCm,
    });
  }
  if (first || toUtc(Date.parse(remoteTastes.updated_at)) > local.preferences) {
    await savePreferences(db, { goals: remoteTastes.goals, display: remoteTastes.display, sourcePriority: remoteTastes.source_priority });
  }

  const now = await updatedAt(db);
  if (first || local.profile > toUtc(Date.parse(remote.updated_at))) {
    const p = await readProfile(db);
    orThrow(
      await cloud().from('user_profiles').update({
        display_name: p.displayName, birth_year: p.birthYear, sex_for_calculation: p.sex, height_cm: p.heightCm, timezone: p.timezone,
        updated_at: now.profile,
      }).eq('user_id', link.userId),
    );
  }
  if (first || local.preferences > toUtc(Date.parse(remoteTastes.updated_at))) {
    const { goals, display, sourcePriority } = await readPreferences(db);
    orThrow(
      await cloud().from('user_preferences').update({
        goals, display: changedFrom(DEFAULTS.display, display), source_priority: sourcePriority, cloud_sync_enabled: true, updated_at: now.preferences,
      }).eq('user_id', link.userId),
    );
  }
  link.profileMerged = true;
  await writeState(db, LINK, link);
  notifyChanged(['user_profiles', 'user_preferences']);
}

const changedFrom = <T extends object>(base: T, now: T): Partial<T> =>
  Object.fromEntries(Object.entries(now).filter(([key, value]) => base[key as keyof T] !== value)) as Partial<T>;

/** คำสั่งลบตามชนิดและช่วงเวลาจากเครื่องอื่น ลบเฉพาะค่าที่มีอยู่ก่อนสั่ง ค่าที่กรอกใหม่หลังจากนั้นไม่ถูกลบ */
async function exchangeRequests(db: Db): Promise<void> {
  const userId = await signedInUser();
  const mine = await knownRequests(db);
  const known = new Set(mine.map((r) => r.id));
  const remote = orThrow(await cloud().from('data_requests').select('id, detail, requested_at').eq('kind', 'delete_type'));
  let erased = 0;
  for (const row of remote) {
    if (known.delete(row.id)) continue;
    const request: StoredRequest = { id: row.id, detail: row.detail, requestedAt: toUtc(Date.parse(row.requested_at)) };
    const { types, from, to } = request.detail;
    await db.transaction(async (tx) => {
      const rows = await eraseRecords(tx, { types, from: from ?? undefined, to: to ?? undefined, createdBefore: request.requestedAt });
      await enqueue(tx, TARGET, rows.map((r) => ({ table: r.table, recordId: r.id, operation: 'delete' })));
      await saveRequest(tx, request);
      erased += rows.length;
    });
  }
  const unsent = mine.filter((r) => known.has(r.id));
  if (unsent.length) {
    orThrow(
      await cloud().from('data_requests').upsert(
        unsent.map((r) => ({
          id: r.id, user_id: userId, kind: 'delete_type', detail: r.detail, status: 'done', requested_at: r.requestedAt, finished_at: r.requestedAt,
        })),
        { onConflict: 'id', ignoreDuplicates: true },
      ),
    );
  }
  if (erased) notifyAll();
}

async function receive(db: Db, link: Link, count: Pick<SyncRun, 'received' | 'inserted' | 'duplicate'>): Promise<void> {
  const owner = await ownerId(db);
  for (const table of RECORD_TABLES) {
    const since = link.cursors[table];
    let newest = since;
    for (let page = 0; ; page++) {
      let query = cloud()
        .from(table)
        .select(table === 'sleep_records' ? '*, stages:sleep_stage_segments(id, stage, source_stage_code, started_at, ended_at)' : '*')
        // ค่าจากสายรัดและแพลตฟอร์มเริ่มรับใน Phase 4 พร้อมการซิงก์รายการอุปกรณ์
        .is('device_id', null)
        .order('updated_at').order('id')
        .range(page * PAGE, (page + 1) * PAGE - 1);
      if (since) query = query.gte('updated_at', toUtc(Date.parse(since) - OVERLAP));
      const rows = orThrow(await query) as unknown as CloudRow[];
      if (rows.length) {
        const result = await acceptFromCloud(rows.map((row) => fromRow(table, row, owner)));
        count.received += rows.length;
        count.inserted += result.inserted;
        count.duplicate += result.duplicate;
        newest = rows.at(-1)!.updated_at as string;
      }
      if (rows.length < PAGE) break;
    }
    if (newest !== since) {
      link.cursors[table] = newest;
      await writeState(db, LINK, link);
    }
  }
}

/** คืนจำนวนรายการที่เซิร์ฟเวอร์ไม่รับ */
async function send(db: Db): Promise<number> {
  let refused = 0;
  for (let after = 0; ; ) {
    const items = await pendingItems(db, TARGET, SEND_BATCH, after);
    if (!items.length) return refused;
    after = items.at(-1)!.id;
    const byTable = new Map<RecordTable, QueueItem[]>();
    for (const item of items) {
      const table = item.table as RecordTable;
      byTable.set(table, [...(byTable.get(table) ?? []), item]);
    }
    for (const [table, group] of byTable) refused += await sendTable(db, table, group);
  }
}

async function sendTable(db: Db, table: RecordTable, items: QueueItem[]): Promise<number> {
  const here = new Map((await recordsToSend(db, table, items.map((i) => i.recordId))).map((r) => [r.id, r]));
  // ลบถาวรในเครื่องแล้ว บนคลาวด์ต้องหายไปด้วย
  const gone = items.filter((i) => !here.has(i.recordId));
  if (gone.length) {
    orThrow(await cloud().from(table).delete().in('id', gone.map((i) => i.recordId)));
    await markSent(db, gone.map((i) => i.id));
  }
  const ready = items.filter((i) => here.has(i.recordId) && !here.get(i.recordId)!.deviceId);
  return sendRecords(db, table, ready, here);
}

async function sendRecords(db: Db, table: RecordTable, items: QueueItem[], here: Map<string, HealthRecord>): Promise<number> {
  if (!items.length) return 0;
  const rows = await Promise.all(
    items.map(async (i) => toRow(here.get(i.recordId)!, table === 'sleep_records' ? await sleepStages(db, i.recordId) : [])),
  );
  const { error } = await cloud().rpc('save_records', { target: table, items: rows });
  if (!error) {
    await markSent(db, items.map((i) => i.id));
    await markSyncStatus(db, table, items.map((i) => i.recordId), 'synced');
    return 0;
  }
  // ปัญหาของทั้งรอบ เช่น ไม่มีอินเทอร์เน็ต ให้หยุดแล้วลองใหม่ทั้งหมดภายหลัง ส่วนระเบียนเดียวที่มีปัญหาต้องไม่ขวางรายการอื่น
  const reason = problemOf(error);
  if (reason !== 'server' || !error.code || /^(5[37]|PGRST)/.test(error.code)) throw new CloudError(reason);
  if (items.length > 1) {
    const half = Math.ceil(items.length / 2);
    return (await sendRecords(db, table, items.slice(0, half), here)) + (await sendRecords(db, table, items.slice(half), here));
  }
  await markFailed(db, items.map((i) => i.id), error.code);
  await markSyncStatus(db, table, items.map((i) => i.recordId), 'failed');
  return 1;
}

/** ซิงก์เองเมื่อเปิดแอปและหลังข้อมูลเปลี่ยน คืนฟังก์ชันสำหรับหยุด */
export function startAutoSync(): () => void {
  if (!cloudReady) return () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = (delay: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      void (async () => {
        const db = await database();
        if ((await readPreferences(db)).cloudSync && (await isAllowed('cloud_sync', db))) await syncNow('auto');
      })().catch(() => undefined);
    }, delay);
  };
  soon(3_000);
  const off = onChange([...new Set(RECORD_TABLES), 'user_profiles', 'data_requests'], () => {
    // การรับข้อมูลเองก็เปลี่ยนตาราง ไม่ต้องเริ่มรอบใหม่เพราะรอบนั้นส่งต่อให้อยู่แล้ว
    if (!running) soon(10_000);
  });
  return () => {
    clearTimeout(timer);
    off();
  };
}

