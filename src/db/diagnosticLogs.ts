// บันทึกของโหมดตรวจสอบ ไม่มีค่าสุขภาพและไม่มี MAC จริง (safeLog.ts ตัดออกก่อนถึงที่นี่)
import { toUtc, type IsoUtc } from '../engine/time';
import type { Db } from './open';

export type DiagnosticKind = 'connection' | 'scan' | 'gatt' | 'error';
export interface DiagnosticEntry {
  id: number;
  sessionId: string;
  kind: DiagnosticKind;
  code: string;
  detail: Record<string, unknown>;
  at: IsoUtc;
}

export async function addDiagnostic(db: Db, entry: Omit<DiagnosticEntry, 'id' | 'at'>): Promise<void> {
  await db.run('INSERT INTO diagnostic_logs (session_id, kind, code, detail, occurred_at) VALUES (?, ?, ?, ?, ?)', [
    entry.sessionId, entry.kind, entry.code, JSON.stringify(entry.detail), toUtc(Date.now()),
  ]);
}

export async function listDiagnostics(db: Db, options: { sessionId?: string; limit?: number } = {}): Promise<DiagnosticEntry[]> {
  const rows = await db.all<{ id: number; session_id: string; kind: DiagnosticKind; code: string; detail: string; occurred_at: string }>(
    `SELECT * FROM diagnostic_logs ${options.sessionId ? 'WHERE session_id = ?' : ''} ORDER BY id DESC LIMIT ${options.limit ?? 200}`,
    options.sessionId ? [options.sessionId] : [],
  );
  return rows.map((r) => ({ id: r.id, sessionId: r.session_id, kind: r.kind, code: r.code, detail: JSON.parse(r.detail), at: r.occurred_at }));
}

export async function purgeDiagnostics(db: Db, before: IsoUtc): Promise<number> {
  return db.run('DELETE FROM diagnostic_logs WHERE occurred_at < ?', [before]);
}
