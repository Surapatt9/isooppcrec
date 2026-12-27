// แปลงระเบียนในมือถือเป็นแถวของตารางบนคลาวด์และกลับกัน รหัสเจ้าของข้อมูลบนคลาวด์ใส่โดยเซิร์ฟเวอร์
import { COMMON, DETAIL_COLUMNS } from '../db/healthRecords';
import type { DataType, HealthRecord, RecordTable, StageSegment } from '../engine/record';
import { toUtc, type IsoUtc } from '../engine/time';

export type CloudRow = Record<string, unknown>;

const TIMES = new Set(['measuredAt', 'measuredEndAt', 'importedAt', 'createdAt', 'updatedAt', 'deletedAt']);

/** PostgreSQL ส่งเวลาละเอียดถึงไมโครวินาทีและต่อท้ายด้วย +00:00 ในแอปใช้รูปแบบเดียว */
const time = (value: unknown): IsoUtc | null =>
  typeof value === 'string' ? toUtc(Date.parse(value.replace(/(\.\d{3})\d+/, '$1'))) : null;

export function toRow(record: HealthRecord, stages: StageSegment[]): CloudRow {
  const { userId: _local, updatedAt: _phoneClock, syncStatus: _here, details, ...common } = record;
  const row: CloudRow = { ...details };
  for (const [key, value] of Object.entries(common)) row[COMMON[key as keyof typeof common]] = value;
  if (stages.length) {
    row.stages = stages.map((s) => ({
      id: s.id, stage: s.stage, source_stage_code: s.sourceStageCode, started_at: s.startedAt, ended_at: s.endedAt,
    }));
  }
  return row;
}

export function fromRow(table: RecordTable, row: CloudRow, owner: string): { record: HealthRecord; stages: StageSegment[] } {
  const common: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(COMMON)) common[key] = TIMES.has(key) ? time(row[column]) : (row[column] ?? null);
  const details = Object.fromEntries(Object.keys(DETAIL_COLUMNS[table]).map((column) => [column, row[column] ?? null]));
  const stages = ((row.stages as CloudRow[] | undefined) ?? []).map((s) => ({
    id: s.id as string,
    stage: s.stage as StageSegment['stage'],
    sourceStageCode: (s.source_stage_code as string | null) ?? null,
    startedAt: time(s.started_at)!,
    endedAt: time(s.ended_at)!,
  }));
  return { record: { ...common, userId: owner, syncStatus: 'synced', details } as unknown as HealthRecord<DataType>, stages };
}
