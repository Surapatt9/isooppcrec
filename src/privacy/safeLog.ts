// ทางเดียวที่เขียนบันทึกการทำงาน รับเฉพาะช่องที่อยู่ในรายชื่อ ค่าสุขภาพ MAC และโทเคนจึงหลุดเข้ามาไม่ได้
import { addDiagnostic, type DiagnosticKind } from '../db/diagnosticLogs';
import { notifyChanged } from '../db/changes';
import { database } from '../db/open';

/** รหัส จำนวน และเวลาเท่านั้น */
const ALLOWED = ['from', 'to', 'reason', 'systemCode', 'rssi', 'count', 'round', 'rounds', 'report'] as const;
export type LogDetail = Partial<Record<(typeof ALLOWED)[number], unknown>>;

const MAC = /\b(?:[0-9A-F]{2}[:-]){5}[0-9A-F]{2}\b|\b[0-9A-F]{12}\b/gi;

/** ปิดบัง MAC ในข้อความ รวมถึงแบบที่บางรุ่นใส่ต่อท้ายชื่อเครื่อง UUID ของ GATT ไม่ถูกแตะ */
export function hideAddress(text: string): string {
  return text.replace(MAC, (found, offset: number) => {
    const partOfUuid = text[offset - 1] === '-' && /[0-9A-F]{4}-$/i.test(text.slice(0, offset));
    return partOfUuid ? found : '[MAC]';
  });
}

function clean(value: unknown): unknown {
  if (typeof value === 'string') return hideAddress(value);
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v)]));
  return value;
}

export const safeDetail = (detail: LogDetail): LogDetail =>
  Object.fromEntries(ALLOWED.filter((key) => detail[key] !== undefined).map((key) => [key, clean(detail[key])]));

export async function safeLog(sessionId: string, kind: DiagnosticKind, code: string, detail: LogDetail = {}): Promise<void> {
  await addDiagnostic(await database(), { sessionId, kind, code, detail: safeDetail(detail) as Record<string, unknown> });
  notifyChanged(['diagnostic_logs']);
}
