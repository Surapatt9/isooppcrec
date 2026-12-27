// คิวรายการที่รอส่งขึ้นคลาวด์ และประวัติการซิงก์แต่ละครั้ง
import { newId } from '../engine/ids';
import { toUtc, type IsoUtc } from '../engine/time';
import type { Db } from './open';
import { ownerId } from './profile';

export interface QueueItem {
  id: number;
  table: string;
  recordId: string;
  operation: 'upsert' | 'delete';
  attempts: number;
}

/** รายการเดิมที่ยังไม่ส่งจะถูกแทนที่ จึงไม่ส่งซ้ำหลายรอบ */
export async function enqueue(db: Db, target: string, items: { table: string; recordId: string; operation: 'upsert' | 'delete' }[]): Promise<void> {
  const now = toUtc(Date.now());
  for (const item of items) {
    await db.run(
      `INSERT INTO sync_queue (target, table_name, record_id, operation, queued_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (target, table_name, record_id) DO UPDATE SET operation = excluded.operation, attempts = 0, last_error = NULL`,
      [target, item.table, item.recordId, item.operation, now],
    );
  }
}

/** อ่านคิวต่อจากรายการที่ระบุ รายการที่ส่งไม่ผ่านจึงไม่ขวางรายการถัดไป */
export async function pendingItems(db: Db, target: string, limit: number, after = 0): Promise<QueueItem[]> {
  const rows = await db.all<{ id: number; table_name: string; record_id: string; operation: QueueItem['operation']; attempts: number }>(
    'SELECT * FROM sync_queue WHERE target = ? AND id > ? ORDER BY id LIMIT ?',
    [target, after, limit],
  );
  return rows.map((r) => ({ id: r.id, table: r.table_name, recordId: r.record_id, operation: r.operation, attempts: r.attempts }));
}

export async function pendingCount(db: Db, target: string): Promise<number> {
  return (await db.get<{ n: number }>('SELECT count(*) AS n FROM sync_queue WHERE target = ?', [target]))?.n ?? 0;
}

export async function markSent(db: Db, ids: number[]): Promise<void> {
  if (ids.length) await db.run(`DELETE FROM sync_queue WHERE id IN (${ids.map(() => '?').join(', ')})`, ids);
}

export async function markFailed(db: Db, ids: number[], error: string): Promise<void> {
  if (!ids.length) return;
  await db.run(`UPDATE sync_queue SET attempts = attempts + 1, last_error = ? WHERE id IN (${ids.map(() => '?').join(', ')})`, [error, ...ids]);
}

export async function clearQueue(db: Db, target: string): Promise<void> {
  await db.run('DELETE FROM sync_queue WHERE target = ?', [target]);
}

export interface SyncRun {
  id: string;
  platform: string;
  direction: 'import' | 'export';
  status: 'running' | 'success' | 'partial' | 'failed' | 'cancelled';
  received: number;
  inserted: number;
  duplicate: number;
  rejected: number;
  errorCode: string | null;
  startedAt: IsoUtc;
  finishedAt: IsoUtc | null;
}

export async function startRun(db: Db, platform: string, direction: SyncRun['direction'], trigger: 'manual' | 'auto' | 'background'): Promise<string> {
  const id = newId();
  await db.run(
    "INSERT INTO sync_history (id, user_id, platform, direction, trigger, status, started_at) VALUES (?, ?, ?, ?, ?, 'running', ?)",
    [id, await ownerId(db), platform, direction, trigger, toUtc(Date.now())],
  );
  return id;
}

export async function finishRun(
  db: Db,
  id: string,
  result: { status: Exclude<SyncRun['status'], 'running'>; errorCode?: string } & Partial<Pick<SyncRun, 'received' | 'inserted' | 'duplicate' | 'rejected'>>,
): Promise<void> {
  await db.run(
    `UPDATE sync_history SET status = ?, error_code = ?, received_count = ?, inserted_count = ?, duplicate_count = ?, rejected_count = ?, finished_at = ?
     WHERE id = ?`,
    [
      result.status, result.errorCode ?? null, result.received ?? 0, result.inserted ?? 0, result.duplicate ?? 0, result.rejected ?? 0,
      toUtc(Date.now()), id,
    ],
  );
}

export async function lastRun(db: Db, platform: string): Promise<SyncRun | null> {
  const r = await db.get<Record<string, never>>('SELECT * FROM sync_history WHERE platform = ? ORDER BY started_at DESC LIMIT 1', [platform]);
  return (
    r && {
      id: r.id!, platform: r.platform!, direction: r.direction!, status: r.status!, received: r.received_count!, inserted: r.inserted_count!,
      duplicate: r.duplicate_count!, rejected: r.rejected_count!, errorCode: r.error_code!, startedAt: r.started_at!, finishedAt: r.finished_at!,
    }
  );
}
