// ไฟล์ผลตรวจสายรัดเป็น JSON ใช้เทียบกับ nRF Connect และส่งให้ผู้ผลิต ไม่มีค่าสุขภาพและไม่มี MAC
import type { DiagnosticEntry } from '../db/diagnosticLogs';
import type { GattReport } from '../devices/gattServiceExplorer';
import { hideAddress } from '../privacy/safeLog';
import { exportName, writeExport, type MadeFile } from './share';

export interface DiagnosticsContent {
  checkedAt: string;
  phone: string;
  appVersion: string;
  /** ผลที่ได้จากอุปกรณ์จำลองต้องมองออกทันที */
  simulated: boolean;
  gates: Record<string, string>;
  report: GattReport;
  log: Pick<DiagnosticEntry, 'at' | 'kind' | 'code' | 'detail'>[];
}

/** ปิดบังซ้ำอีกชั้นตอนเขียนไฟล์ แม้บันทึกจะปิดบังมาแล้ว */
export const diagnosticsText = (content: DiagnosticsContent): string => hideAddress(JSON.stringify(content, null, 2));

export const exportDiagnostics = (content: DiagnosticsContent): Promise<MadeFile> =>
  writeExport(exportName('band-check', 'json'), diagnosticsText(content));
