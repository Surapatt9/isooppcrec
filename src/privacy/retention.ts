// ลบข้อมูลที่ครบอายุตาม SECURITY_POLICY หัวข้อ 6 ทำวันละครั้งตอนเปิดแอป
import { purgeConnections } from '../db/devices';
import { purgeDiagnostics } from '../db/diagnosticLogs';
import { purgeDeleted } from '../db/healthRecords';
import { readState, writeState } from '../db/localState';
import { database } from '../db/open';
import { toUtc } from '../engine/time';

const DAY = 86_400_000;
export const KEEP_DAYS = { connections: 30, diagnostics: 30, deletedRecords: 30 } as const;

export async function runRetention(now = Date.now()): Promise<boolean> {
  const db = await database();
  const last = await readState<number>(db, 'retention.lastRun');
  if (last !== null && now - last < DAY && now >= last) return false;
  const before = (days: number) => toUtc(now - days * DAY);
  await purgeConnections(db, before(KEEP_DAYS.connections));
  await purgeDiagnostics(db, before(KEEP_DAYS.diagnostics));
  await purgeDeleted(db, before(KEEP_DAYS.deletedRecords));
  await writeState(db, 'retention.lastRun', now);
  return true;
}
