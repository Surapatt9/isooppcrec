// ทางเข้าเดียวของระเบียนสุขภาพทุกแหล่ง: ตรวจความยินยอม แปลงหน่วย ตรวจค่า กันซ้ำ แล้วบันทึกเป็นชุดเดียว
import { notifyChanged } from '../db/changes';
import { erasedRanges } from '../db/consents';
import { recordById, saveFromCloud, saveRecord, type SaveOutcome } from '../db/healthRecords';
import { database, type Db } from '../db/open';
import { ownerId, readPreferences } from '../db/profile';
import { enqueue } from '../db/syncLog';
import { requireConsent } from '../privacy/consents';
import { dedupeKey } from './dedupe';
import { newId } from './ids';
import { normalize, type Normalized } from './normalize';
import { tableOf, type DataType, type Draft, type HealthRecord, type StageSegment } from './record';
import { localDay, toUtc, type LocalDay } from './time';
import { validate, type Rejection } from './validate';

export interface IngestResult {
  received: number;
  inserted: number;
  updated: number;
  duplicate: number;
  /** ค่าที่เก็บไว้แต่ไม่นำไปคำนวณ */
  suspect: number;
  rejected: { index: number; reason: Rejection }[];
  /** รหัสของรายการที่เพิ่มหรือเปลี่ยน */
  ids: string[];
}

type Changed = { days: Set<LocalDay>; types: Set<DataType> };
type AfterIngest = (changed: Changed) => Promise<void>;
let afterIngest: AfterIngest | null = null;

/** ให้ scores.ts คำนวณคะแนนของวันที่เปลี่ยน ลงทะเบียนแบบนี้เพื่อไม่ให้สองไฟล์เรียกกันวน */
export function setAfterIngest(work: AfterIngest | null): void {
  afterIngest = work;
}

type Erased = Awaited<ReturnType<typeof erasedRanges>>;

/** ผู้ใช้สั่งลบช่วงนี้แล้ว การอ่านย้อนหลังต้องไม่นำกลับมา ค่าที่ผู้ใช้กรอกใหม่เองไม่ติดกฎนี้ */
function wasErased(n: Normalized, erased: Erased): boolean {
  if (n.draft.origin === 'manual') return false;
  return erased.some(
    (r) =>
      r.types.includes(n.draft.dataType) &&
      (!r.from || n.measuredAt >= r.from) &&
      n.measuredAt < (r.to ?? r.requestedAt),
  );
}

function toRecord(n: Normalized, verdict: Extract<ReturnType<typeof validate>, { ok: true }>, userId: string, now: string): HealthRecord {
  const { draft } = n;
  return {
    id: newId(),
    userId,
    deviceId: draft.deviceId ?? null,
    dataType: draft.dataType,
    value: n.value,
    unit: n.unit,
    measuredAt: n.measuredAt,
    measuredEndAt: n.measuredEndAt,
    timezone: n.timezone,
    sourceLocalTime: n.sourceLocalTime,
    origin: draft.origin,
    sourcePlatform: draft.sourcePlatform,
    connectionMethod: draft.connectionMethod,
    sourceApp: draft.sourceApp ?? null,
    // ค่าที่กรอกเองเก็บรหัสของรายการไว้ด้วย การแก้ไขจึงได้กุญแจกันซ้ำตัวเดิม
    sourceRecordId: draft.sourceRecordId ?? (draft.dedupe.kind === 'manual' ? draft.dedupe.entryId : null),
    sourceVersion: draft.sourceVersion ?? 1,
    dedupeKey: dedupeKey(n),
    dataQuality: verdict.quality,
    validationStatus: verdict.status,
    syncStatus: 'local_only',
    derivedFrom: draft.derivedFrom ?? null,
    importedAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    details: draft.details,
  };
}

const segments = (n: Normalized): StageSegment[] =>
  n.stages.map((s) => ({ id: newId(), stage: s.stage, sourceStageCode: s.sourceCode, startedAt: s.start, endedAt: s.end }));

export async function ingest(drafts: readonly Draft[]): Promise<IngestResult> {
  const db = await database();
  await requireConsent('process_health_data', db);

  const result: IngestResult = { received: drafts.length, inserted: 0, updated: 0, duplicate: 0, suspect: 0, rejected: [], ids: [] };
  const changed: Changed = { days: new Set(), types: new Set() };
  const userId = await ownerId(db);
  const now = toUtc(Date.now());
  const erased = await erasedRanges(db);

  const accepted: { record: HealthRecord; stages: StageSegment[] }[] = [];
  drafts.forEach((draft, index) => {
    const normalized = normalize(draft);
    if (typeof normalized === 'string') return void result.rejected.push({ index, reason: normalized });
    const verdict = validate(normalized);
    if (!verdict.ok) return void result.rejected.push({ index, reason: verdict.reason });
    if (wasErased(normalized, erased)) return void result.rejected.push({ index, reason: 'erased_by_user' });
    accepted.push({ record: toRecord(normalized, verdict, userId, now), stages: segments(normalized) });
  });

  await db.transaction(async (tx) => {
    const cloud = (await readPreferences(tx)).cloudSync;
    for (const { record, stages } of accepted) {
      const outcome = await saveRecord(tx, cloud ? { ...record, syncStatus: 'pending' } : record, stages);
      result[outcome]++;
      if (outcome === 'duplicate') continue;
      if (record.validationStatus === 'suspect') result.suspect++;
      const saved = outcome === 'inserted' ? record.id : await savedId(tx, record);
      result.ids.push(saved);
      changed.types.add(record.dataType);
      // การนอนนับเป็นของวันที่ตื่น
      changed.days.add(localDay(record.measuredEndAt ?? record.measuredAt, record.timezone));
      if (cloud) await enqueue(tx, 'cloud', [{ table: tableOf(record.dataType), recordId: saved, operation: 'upsert' }]);
    }
  });

  if (changed.types.size) {
    notifyChanged([...changed.types].map(tableOf));
    await afterIngest?.(changed);
  }
  return result;
}

/** ระเบียนที่แอปเคยบันทึกเองแล้วส่งขึ้นคลาวด์ ผ่านการแปลงหน่วยและตรวจค่ามาแล้ว กฎของฐานข้อมูลในเครื่องตรวจซ้ำอีกชั้น */
export async function acceptFromCloud(items: { record: HealthRecord; stages: StageSegment[] }[]): Promise<Record<SaveOutcome, number>> {
  const db = await database();
  await requireConsent('process_health_data', db);
  const count: Record<SaveOutcome, number> = { inserted: 0, updated: 0, duplicate: 0 };
  const changed: Changed = { days: new Set(), types: new Set() };
  await db.transaction(async (tx) => {
    for (const { record, stages } of items) {
      const outcome = await saveFromCloud(tx, record, stages);
      count[outcome]++;
      if (outcome === 'duplicate') continue;
      changed.types.add(record.dataType);
      changed.days.add(localDay(record.measuredEndAt ?? record.measuredAt, record.timezone));
    }
  });
  if (changed.types.size) {
    notifyChanged([...changed.types].map(tableOf));
    await afterIngest?.(changed);
  }
  return count;
}

async function savedId(db: Db, record: HealthRecord): Promise<string> {
  const row = await db.get<{ id: string }>(`SELECT id FROM ${tableOf(record.dataType)} WHERE user_id = ? AND dedupe_key = ?`, [
    record.userId, record.dedupeKey,
  ]);
  return row!.id;
}

/** ระเบียนเดิมของค่าที่กรอกเอง สำหรับแก้ไข ค่าจากอุปกรณ์แก้ไม่ได้ */
export async function editableRecord(dataType: DataType, id: string): Promise<HealthRecord | null> {
  const record = await recordById(await database(), dataType, id);
  return record?.origin === 'manual' ? record : null;
}
