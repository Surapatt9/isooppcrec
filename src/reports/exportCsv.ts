// ไฟล์ CSV หนึ่งแถวต่อหนึ่งค่า มีหน่วย เวลา และที่มาครบทุกแถว ผู้ใช้กดเองเท่านั้น
import { addDataRequest } from '../db/consents';
import { readRecords, sleepStages, type RecordQuery } from '../db/healthRecords';
import { database } from '../db/open';
import type { DataType, Details, HealthRecord } from '../engine/record';
import { localDateTime, minutesBetween } from '../engine/time';
import { t, type TextKey } from '../i18n';
import { exportName, writeExport, type MadeFile } from './share';

export type ExportChoice = Pick<RecordQuery, 'types' | 'from' | 'to'> & { label: string };

const PAGE = 2000;

/** ขึ้นต้นด้วย = + - @ โปรแกรมตารางจะรันเป็นสูตร จึงใส่ ' นำหน้าเฉพาะข้อความ ตัวเลขติดลบไม่แตะ */
export function cell(value: string | number | null): string {
  if (value === null) return '';
  if (typeof value === 'number') return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** ค่าที่อ่านได้ของชนิดที่ไม่มีค่าเดียว */
function readable(r: HealthRecord): string | number | null {
  if (r.dataType === 'blood_pressure') {
    const d = r.details as Details['blood_pressure_records'];
    return `${d.systolic}/${d.diastolic}`;
  }
  if (r.dataType === 'workout') return Math.round((r.details as Details['workout_records']).duration_seconds / 60);
  if (r.dataType === 'sleep_session' && r.value === null) return r.measuredEndAt && Math.round(minutesBetween(r.measuredAt, r.measuredEndAt));
  return r.value;
}

const detail = (r: HealthRecord): string => {
  const known = Object.entries(r.details).filter(([, value]) => value !== null);
  return known.length ? JSON.stringify(Object.fromEntries(known)) : '';
};

/** ค่าที่แอปคำนวณเอง ใช้ชื่อแอปแทนรหัสภายใน */
const sourceName = (r: HealthRecord): string => (r.sourcePlatform === 'loop_health' ? 'isoop' : r.sourcePlatform);

const row = (r: HealthRecord): string =>
  [
    r.dataType, t(`type.${r.dataType}`), readable(r), r.unit, localDateTime(r.measuredAt, r.timezone),
    r.measuredEndAt && localDateTime(r.measuredEndAt, r.timezone), r.timezone, r.measuredAt, t(`originFull.${r.origin}`), sourceName(r),
    r.sourceApp, r.dataQuality, detail(r),
  ]
    .map(cell)
    .join(',');

const HEAD: TextKey[] = [
  'csv.type', 'csv.value', 'csv.unit', 'csv.start', 'csv.end', 'csv.timezone', 'csv.utc', 'csv.origin', 'csv.source', 'csv.app',
  'csv.quality', 'csv.detail',
];

export async function csvText(choice: Omit<ExportChoice, 'label'>): Promise<string> {
  const db = await database();
  const lines = [['data_type', ...HEAD.map((key) => t(key))].map(cell).join(',')];
  for (let offset = 0; ; offset += PAGE) {
    const page = await readRecords<DataType>(db, { ...choice, order: 'asc', limit: PAGE, offset });
    for (const record of page) {
      lines.push(row(record));
      if (record.dataType !== 'sleep_session' || !(record.details as Details['sleep_records']).has_stages) continue;
      for (const s of await sleepStages(db, record.id)) {
        lines.push(
          ['sleep_stage', s.stage, Math.round(minutesBetween(s.startedAt, s.endedAt)), 'min', localDateTime(s.startedAt, record.timezone),
            localDateTime(s.endedAt, record.timezone), record.timezone, s.startedAt, t(`originFull.${record.origin}`), sourceName(record),
            record.sourceApp, record.dataQuality, ''].map(cell).join(','),
        );
      }
    }
    if (page.length < PAGE) break;
  }
  // BOM ทำให้ Excel อ่านภาษาไทยถูก
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export async function exportCsv({ label, ...choice }: ExportChoice): Promise<MadeFile> {
  const file = await writeExport(exportName(label, 'csv'), await csvText(choice));
  await addDataRequest(await database(), 'export', { types: [...choice.types], from: choice.from ?? null, to: choice.to ?? null });
  return file;
}
