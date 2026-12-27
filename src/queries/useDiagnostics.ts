// ผลตรวจสายรัดครั้งล่าสุด ด่าน 1–4 บันทึก และไฟล์ผลตรวจ
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { listDiagnostics, type DiagnosticEntry } from '@/db/diagnosticLogs';
import { database } from '@/db/open';
import { CHECKPOINTS, checkpointFound, familyGate, type GateResult, type GattReport } from '@/devices/gattServiceExplorer';
import { engine } from '@/devices/MajdomoLoopBluetoothEngine';
import { exportDiagnostics } from '@/reports/exportDiagnostics';
import { shareFile } from '@/reports/share';
import { useLive, type Live } from './useLive';

export { CHECKPOINTS, checkpointFound } from '@/devices/gattServiceExplorer';
export type { ExploredService, GateResult, GattReport } from '@/devices/gattServiceExplorer';
export type { DiagnosticEntry } from '@/db/diagnosticLogs';

export interface Diagnostics {
  report: GattReport | null;
  checkedAt: string | null;
  sessionId: string | null;
  family: GateResult;
  log: DiagnosticEntry[];
}

export function useDiagnostics(): Live<Diagnostics> {
  return useLive(['diagnostic_logs'], '', async () => {
    const log = await listDiagnostics(await database());
    const last = log.find((e) => e.code === 'GATT_READ');
    const report = (last?.detail.report as GattReport | undefined) ?? null;
    return { report, checkedAt: last?.at ?? null, sessionId: last?.sessionId ?? null, family: familyGate(report), log };
  });
}

export async function shareDiagnostics(d: Diagnostics): Promise<void> {
  if (!d.report || !d.checkedAt) return;
  const found = Object.fromEntries(CHECKPOINTS.map((c) => [`${c.key} ${c.uuid}`, String(checkpointFound(d.report, c.key))]));
  await shareFile(
    await exportDiagnostics({
      checkedAt: d.checkedAt,
      phone: `${Platform.OS} ${Platform.Version}`,
      appVersion: Constants.expoConfig?.version ?? 'unknown',
      simulated: engine.get().simulated,
      gates: { family: d.family, ...found },
      report: d.report,
      log: d.log.filter((e) => e.sessionId === d.sessionId && e.code !== 'GATT_READ').map(({ at, kind, code, detail }) => ({ at, kind, code, detail })),
    }),
  );
}
