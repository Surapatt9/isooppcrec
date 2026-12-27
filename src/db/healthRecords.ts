// อ่านและบันทึกระเบียนสุขภาพทุกชนิด การเพิ่มระเบียนต้องเรียกผ่าน src/engine/ingest.ts เท่านั้น
import { RECORD_TABLES, tableOf, typesIn, type DataType, type HealthRecord, type MealContext, type Origin, type RecordTable, type StageSegment } from '../engine/record';
import type { IsoUtc } from '../engine/time';
import type { Db, SqlValue } from './open';

type ColumnKind = 'plain' | 'json' | 'bool';

/** คอลัมน์ร่วมของทุกตาราง ชื่อช่องในโค้ด → ชื่อคอลัมน์ */
export const COMMON = {
  id: 'id', userId: 'user_id', deviceId: 'device_id', dataType: 'data_type', value: 'value', unit: 'unit',
  measuredAt: 'measured_at', measuredEndAt: 'measured_end_at', timezone: 'timezone', sourceLocalTime: 'source_local_time',
  origin: 'origin', sourcePlatform: 'source_platform', connectionMethod: 'connection_method', sourceApp: 'source_app',
  sourceRecordId: 'source_record_id', sourceVersion: 'source_version', dedupeKey: 'dedupe_key', dataQuality: 'data_quality',
  validationStatus: 'validation_status', syncStatus: 'sync_status', derivedFrom: 'derived_from', importedAt: 'imported_at',
  createdAt: 'created_at', updatedAt: 'updated_at', deletedAt: 'deleted_at',
} as const satisfies Record<Exclude<keyof HealthRecord, 'details'>, string>;

/** คอลัมน์เฉพาะตาราง */
const SCORE: Record<string, ColumnKind> = { formula_version: 'plain', contributors: 'json', inputs_complete: 'bool' };
export const DETAIL_COLUMNS: Record<RecordTable, Record<string, ColumnKind>> = {
  heart_rate_records: { context: 'plain' },
  hrv_records: { method: 'plain', window_seconds: 'plain', rr_ms: 'json' },
  ecg_records: {
    sample_rate_hz: 'plain', lead: 'plain', duration_seconds: 'plain', samples_uv: 'json', avg_hr_bpm: 'plain',
    source_classification: 'plain',
  },
  sleep_records: { asleep_minutes: 'plain', awake_minutes: 'plain', has_stages: 'bool', source_quality_score: 'plain' },
  activity_records: {},
  workout_records: {
    sport: 'plain', duration_seconds: 'plain', distance_m: 'plain', active_calories_kcal: 'plain', avg_hr_bpm: 'plain',
    max_hr_bpm: 'plain', has_route: 'bool',
  },
  spo2_records: {},
  blood_pressure_records: { systolic: 'plain', diastolic: 'plain', method: 'plain' },
  blood_glucose_records: { meal_context: 'plain', specimen: 'plain' },
  body_metrics: {},
  other_vital_records: { scale_note: 'plain' },
  recovery_records: SCORE,
  score_records: SCORE,
};

const COMMON_KEYS = Object.keys(COMMON) as (keyof typeof COMMON)[];

function toSql(value: unknown, kind: ColumnKind): SqlValue {
  if (value === null || value === undefined) return null;
  if (kind === 'json') return JSON.stringify(value);
  if (kind === 'bool') return value ? 1 : 0;
  return value as SqlValue;
}

function fromSql(value: unknown, kind: ColumnKind): unknown {
  if (value === null || value === undefined) return null;
  if (kind === 'json') return JSON.parse(value as string);
  if (kind === 'bool') return value === 1;
  return value;
}

export type SaveOutcome = 'inserted' | 'updated' | 'duplicate';

function toColumns(record: HealthRecord): { table: RecordTable; columns: string[]; values: SqlValue[] } {
  const table = tableOf(record.dataType);
  const kinds = DETAIL_COLUMNS[table];
  const details = record.details as Record<string, unknown>;
  return {
    table,
    columns: [...COMMON_KEYS.map((key) => COMMON[key]), ...Object.keys(kinds)],
    values: [
      ...COMMON_KEYS.map((key) => toSql(record[key], key === 'derivedFrom' ? 'json' : 'plain')),
      ...Object.entries(kinds).map(([column, kind]) => toSql(details[column], kind)),
    ],
  };
}

const NEVER_CHANGE = new Set(['id', 'user_id', 'dedupe_key', 'created_at']);

async function overwrite(db: Db, table: RecordTable, id: string, columns: string[], values: SqlValue[]): Promise<void> {
  const changed = columns.map((column, i) => ({ column, value: values[i]! })).filter((c) => !NEVER_CHANGE.has(c.column));
  await db.run(`UPDATE ${table} SET ${changed.map((c) => `${c.column} = ?`).join(', ')} WHERE id = ?`, [...changed.map((c) => c.value), id]);
}

async function saveStages(db: Db, sleepId: string, userId: string, stages: StageSegment[]): Promise<void> {
  await db.run('DELETE FROM sleep_stage_segments WHERE sleep_record_id = ?', [sleepId]);
  for (const s of stages) {
    await db.run(
      `INSERT INTO sleep_stage_segments (id, sleep_record_id, user_id, stage, source_stage_code, started_at, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [s.id, sleepId, userId, s.stage, s.sourceStageCode, s.startedAt, s.endedAt],
    );
  }
}

/** บันทึกหนึ่งระเบียน เวอร์ชันใหม่กว่าเท่านั้นที่ทับของเดิม รายการที่ผู้ใช้ลบแล้วจะไม่กลับมา */
export async function saveRecord(db: Db, record: HealthRecord, stages: StageSegment[] = []): Promise<SaveOutcome> {
  const { table, columns, values } = toColumns(record);
  const known = await db.get<{ id: string; source_version: number; deleted_at: string | null }>(
    `SELECT id, source_version, deleted_at FROM ${table} WHERE user_id = ? AND dedupe_key = ?`,
    [record.userId, record.dedupeKey],
  );
  if (known && (known.deleted_at || known.source_version >= record.sourceVersion)) return 'duplicate';

  if (known) await overwrite(db, table, known.id, columns, values);
  else await db.run(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, values);

  if (table === 'sleep_records') await saveStages(db, known?.id ?? record.id, record.userId, stages);
  return known ? 'updated' : 'inserted';
}

interface Row extends Record<string, unknown> {
  details: string;
}

function toRecord<T extends DataType>(row: Row): HealthRecord<T> {
  const record: Record<string, unknown> = {};
  for (const key of COMMON_KEYS) record[key] = fromSql(row[COMMON[key]], key === 'derivedFrom' ? 'json' : 'plain');
  const kinds = DETAIL_COLUMNS[tableOf(record.dataType as DataType)];
  const raw = JSON.parse(row.details) as Record<string, unknown>;
  record.details = Object.fromEntries(Object.entries(kinds).map(([column, kind]) => [column, fromSql(raw[column], kind)]));
  return record as unknown as HealthRecord<T>;
}

export interface RecordQuery<T extends DataType = DataType> {
  types: readonly T[];
  from?: IsoUtc;
  /** ไม่รวมเวลานี้ */
  to?: IsoUtc;
  origins?: readonly Origin[];
  /** ค่าน่าสงสัยเก็บไว้ให้ดู แต่ไม่นำไปคำนวณ */
  onlyValid?: boolean;
  order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

const marks = (list: readonly unknown[]) => list.map(() => '?').join(', ');

function conditions(q: Omit<RecordQuery, 'order' | 'limit' | 'offset'>, types: readonly DataType[]): { sql: string; params: SqlValue[] } {
  const where = ['deleted_at IS NULL', `data_type IN (${marks(types)})`];
  const params: SqlValue[] = [...types];
  if (q.from) {
    where.push('measured_at >= ?');
    params.push(q.from);
  }
  if (q.to) {
    where.push('measured_at < ?');
    params.push(q.to);
  }
  if (q.origins) {
    where.push(`origin IN (${marks(q.origins)})`);
    params.push(...q.origins);
  }
  where.push(q.onlyValid ? "validation_status = 'valid'" : "validation_status <> 'rejected'");
  return { sql: where.join(' AND '), params };
}

/** json_object รับอาร์กิวเมนต์ได้จำกัด ตารางของเรามีไม่เกิน 7 คอลัมน์เฉพาะ จึงอยู่ในขอบเขต */
const detailJson = (table: RecordTable) =>
  `json_object(${Object.keys(DETAIL_COLUMNS[table]).map((c) => `'${c}', ${c}`).join(', ')}) AS details`;

function union(q: Omit<RecordQuery, 'order' | 'limit' | 'offset'>, select: (table: RecordTable) => string) {
  const params: SqlValue[] = [];
  const parts = RECORD_TABLES.flatMap((table) => {
    const types = typesIn(table).filter((t) => (q.types as readonly DataType[]).includes(t));
    if (!types.length) return [];
    const { sql, params: own } = conditions(q, types);
    params.push(...own);
    return [`SELECT ${select(table)} FROM ${table} WHERE ${sql}`];
  });
  return { sql: parts.join(' UNION ALL '), params };
}

export async function readRecords<T extends DataType>(db: Db, q: RecordQuery<T>): Promise<HealthRecord<T>[]> {
  if (!q.types.length) return [];
  const columns = COMMON_KEYS.map((key) => COMMON[key]).join(', ');
  const { sql, params } = union(q, (table) => `${columns}, ${detailJson(table)}`);
  const direction = q.order === 'asc' ? 'ASC' : 'DESC';
  const paging = q.limit === undefined ? '' : ` LIMIT ${Math.floor(q.limit)} OFFSET ${Math.floor(q.offset ?? 0)}`;
  const rows = await db.all<Row>(`${sql} ORDER BY measured_at ${direction}, id ${direction}${paging}`, params);
  return rows.map((row) => toRecord<T>(row));
}

export async function countRecords(db: Db, q: Omit<RecordQuery, 'order' | 'limit' | 'offset'>): Promise<number> {
  if (!q.types.length) return 0;
  const { sql, params } = union(q, () => '1');
  return (await db.get<{ n: number }>(`SELECT count(*) AS n FROM (${sql})`, params))?.n ?? 0;
}

/** จำนวนและเวลาล่าสุดของแต่ละชนิด ใช้บอกว่ามีข้อมูลอะไรอยู่บ้าง */
export async function recordSummary(db: Db): Promise<{ dataType: DataType; count: number; first: IsoUtc; last: IsoUtc }[]> {
  const parts = RECORD_TABLES.map(
    (t) => `SELECT data_type, count(*) AS n, min(measured_at) AS first, max(measured_at) AS last FROM ${t} WHERE deleted_at IS NULL GROUP BY data_type`,
  );
  const rows = await db.all<{ data_type: DataType; n: number; first: string; last: string }>(parts.join(' UNION ALL '));
  return rows.map((r) => ({ dataType: r.data_type, count: r.n, first: r.first, last: r.last }));
}

/** มีคืนที่วัดเวลาหลับจริงแล้วหรือยัง เวลาที่กรอกเองเป็นเวลาบนเตียงเท่านั้น */
export async function hasMeasuredSleep(db: Db): Promise<boolean> {
  return (await db.get('SELECT 1 AS yes FROM sleep_records WHERE asleep_minutes IS NOT NULL AND deleted_at IS NULL LIMIT 1')) !== null;
}

/** ช่วงอาหารที่มีค่าน้ำตาลบันทึกไว้ */
export async function mealContexts(db: Db): Promise<MealContext[]> {
  return (await db.all<{ meal: MealContext }>('SELECT DISTINCT meal_context AS meal FROM blood_glucose_records WHERE deleted_at IS NULL')).map((r) => r.meal);
}

export async function latestRecord<T extends DataType>(db: Db, dataType: T, before?: IsoUtc): Promise<HealthRecord<T> | null> {
  return (await readRecords(db, { types: [dataType], to: before, onlyValid: true, limit: 1 }))[0] ?? null;
}

export async function recordById(db: Db, dataType: DataType, id: string): Promise<HealthRecord | null> {
  const table = tableOf(dataType);
  const columns = COMMON_KEYS.map((key) => COMMON[key]).join(', ');
  const row = await db.get<Row>(`SELECT ${columns}, ${detailJson(table)} FROM ${table} WHERE id = ? AND deleted_at IS NULL`, [id]);
  return row && toRecord(row);
}

export async function sleepStages(db: Db, sleepRecordId: string): Promise<StageSegment[]> {
  const rows = await db.all<{ id: string; stage: StageSegment['stage']; source_stage_code: string | null; started_at: string; ended_at: string }>(
    'SELECT id, stage, source_stage_code, started_at, ended_at FROM sleep_stage_segments WHERE sleep_record_id = ? ORDER BY started_at',
    [sleepRecordId],
  );
  return rows.map((r) => ({ id: r.id, stage: r.stage, sourceStageCode: r.source_stage_code, startedAt: r.started_at, endedAt: r.ended_at }));
}

/** ระเบียนตามรหัส รวมรายการที่ลบแล้ว ใช้ส่งขึ้นคลาวด์ */
export async function recordsToSend(db: Db, table: RecordTable, ids: string[]): Promise<HealthRecord[]> {
  if (!ids.length) return [];
  const columns = COMMON_KEYS.map((key) => COMMON[key]).join(', ');
  return (await db.all<Row>(`SELECT ${columns}, ${detailJson(table)} FROM ${table} WHERE id IN (${marks(ids)})`, ids)).map((row) => toRecord(row));
}

export async function idsOf(db: Db, table: RecordTable): Promise<string[]> {
  return (await db.all<{ id: string }>(`SELECT id FROM ${table}`)).map((r) => r.id);
}

export async function markSyncStatus(db: Db, table: RecordTable, ids: string[], status: 'synced' | 'failed'): Promise<void> {
  if (ids.length) await db.run(`UPDATE ${table} SET sync_status = ? WHERE id IN (${marks(ids)})`, [status, ...ids]);
}

/** รับระเบียนจากคลาวด์ ใช้รหัสของคลาวด์เสมอเพื่อให้ทุกเครื่องเรียกรายการเดียวกันด้วยรหัสเดียวกัน
 *  ค่าในเครื่องที่ใหม่กว่า หรือที่เพิ่งลบหรือเลิกลบและยังไม่ได้ส่ง ไม่ถูกทับ */
export async function saveFromCloud(db: Db, record: HealthRecord, stages: StageSegment[]): Promise<SaveOutcome> {
  const { table, columns, values } = toColumns(record);
  const known = await db.get<{ id: string; source_version: number; deleted_at: string | null }>(
    `SELECT id, source_version, deleted_at FROM ${table} WHERE user_id = ? AND dedupe_key = ?`,
    [record.userId, record.dedupeKey],
  );
  const waitingFor = (id: string) =>
    db.get<{ operation: string }>("SELECT operation FROM sync_queue WHERE target = 'cloud' AND table_name = ? AND record_id = ?", [table, id]);
  if (!known) {
    // ผู้ใช้ลบถาวรในเครื่องนี้แล้วแต่ยังไม่ได้บอกคลาวด์ ห้ามนำกลับมา
    if ((await waitingFor(record.id))?.operation === 'delete') return 'duplicate';
    await db.run(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, values);
    if (table === 'sleep_records') await saveStages(db, record.id, record.userId, stages);
    return 'inserted';
  }
  const waiting = await waitingFor(known.id);
  if (known.id !== record.id) {
    if (table === 'sleep_records') await db.run('DELETE FROM sleep_stage_segments WHERE sleep_record_id = ?', [known.id]);
    await db.run(`UPDATE ${table} SET id = ? WHERE id = ?`, [record.id, known.id]);
    await db.run("UPDATE sync_queue SET record_id = ? WHERE target = 'cloud' AND table_name = ? AND record_id = ?", [record.id, table, known.id]);
  }
  const keepLocal =
    known.source_version > record.sourceVersion ||
    (!!waiting && known.source_version === record.sourceVersion && !!known.deleted_at !== !!record.deletedAt);
  if (!keepLocal) {
    await overwrite(db, table, record.id, columns, values);
    await db.run("DELETE FROM sync_queue WHERE target = 'cloud' AND table_name = ? AND record_id = ?", [table, record.id]);
  }
  if (table === 'sleep_records' && (!keepLocal || known.id !== record.id)) await saveStages(db, record.id, record.userId, stages);
  return keepLocal ? 'duplicate' : 'updated';
}

/** ลบทีละรายการ เก็บเครื่องหมายไว้เพื่อบอกคลาวด์และกันไม่ให้การอ่านซ้ำนำกลับมา ค่าจริงถูกลบเมื่อครบอายุ */
export async function markDeleted(db: Db, dataType: DataType, id: string, now: IsoUtc): Promise<boolean> {
  return (await db.run(`UPDATE ${tableOf(dataType)} SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`, [now, now, id])) > 0;
}

export async function restoreDeleted(db: Db, dataType: DataType, id: string, now: IsoUtc): Promise<boolean> {
  return (await db.run(`UPDATE ${tableOf(dataType)} SET deleted_at = NULL, updated_at = ? WHERE id = ?`, [now, id])) > 0;
}

/** ลบถาวรตามชนิดและช่วงเวลา คืนรหัสที่ลบเพื่อให้คลาวด์ลบตาม */
export async function eraseRecords(
  db: Db,
  q: { types: readonly DataType[]; from?: IsoUtc; to?: IsoUtc; createdBefore?: IsoUtc; sourcePlatform?: string },
): Promise<{ table: RecordTable; id: string }[]> {
  const erased: { table: RecordTable; id: string }[] = [];
  for (const table of RECORD_TABLES) {
    const types = typesIn(table).filter((t) => q.types.includes(t));
    if (!types.length) continue;
    const where = [`data_type IN (${marks(types)})`];
    const params: SqlValue[] = [...types];
    if (q.from) {
      where.push('measured_at >= ?');
      params.push(q.from);
    }
    if (q.to) {
      where.push('measured_at < ?');
      params.push(q.to);
    }
    if (q.createdBefore) {
      where.push('created_at < ?');
      params.push(q.createdBefore);
    }
    if (q.sourcePlatform) {
      where.push('source_platform = ?');
      params.push(q.sourcePlatform);
    }
    const rows = await db.all<{ id: string }>(`SELECT id FROM ${table} WHERE ${where.join(' AND ')}`, params);
    await db.run(`DELETE FROM ${table} WHERE ${where.join(' AND ')}`, params);
    erased.push(...rows.map(({ id }) => ({ table, id })));
  }
  return erased;
}

/** ลบค่าของรายการที่ผู้ใช้ลบไว้นานเกินกำหนดแล้ว */
export async function purgeDeleted(db: Db, before: IsoUtc): Promise<number> {
  let purged = 0;
  for (const table of RECORD_TABLES) purged += await db.run(`DELETE FROM ${table} WHERE deleted_at < ?`, [before]);
  return purged;
}
