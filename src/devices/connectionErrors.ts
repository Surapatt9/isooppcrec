// แปลงรหัสข้อผิดพลาดเป็นปัญหาที่หน้าจออธิบายได้ ข้อความอยู่ใน src/i18n ที่ problem.<code>
import type { BleErrorCode } from '../../modules/majdomo-loop-ble';

export type ProblemCode =
  | 'notInBuild'
  | 'bluetoothOff'
  | 'bluetoothUnsupported'
  | 'noPermission'
  | 'locationOff'
  | 'scanTooOften'
  | 'scanFailed'
  | 'notFound'
  | 'cannotConnect'
  | 'lost'
  | 'mustSearchAgain'
  | 'readFailed'
  | 'unexpected';

/** สิ่งที่ผู้ใช้ทำต่อได้ หน้าจอใช้เลือกปุ่ม */
export type Remedy = 'openSettings' | 'search' | 'reconnect' | 'none';

export interface Problem {
  code: ProblemCode;
  remedy: Remedy;
}

const REMEDY: Record<ProblemCode, Remedy> = {
  notInBuild: 'none',
  bluetoothOff: 'openSettings',
  bluetoothUnsupported: 'none',
  noPermission: 'openSettings',
  locationOff: 'openSettings',
  scanTooOften: 'search',
  scanFailed: 'search',
  notFound: 'search',
  cannotConnect: 'reconnect',
  lost: 'reconnect',
  mustSearchAgain: 'search',
  readFailed: 'reconnect',
  unexpected: 'search',
};

const FROM_NATIVE: Record<BleErrorCode, ProblemCode> = {
  BLUETOOTH_OFF: 'bluetoothOff',
  BLUETOOTH_UNSUPPORTED: 'bluetoothUnsupported',
  NO_PERMISSION: 'noPermission',
  LOCATION_OFF: 'locationOff',
  SCAN_TOO_OFTEN: 'scanTooOften',
  SCAN_FAILED: 'scanFailed',
  BUSY: 'unexpected',
  UNKNOWN_DEVICE: 'mustSearchAgain',
  CONNECTION_FAILED: 'cannotConnect',
  CONNECTION_LOST: 'lost',
  NOT_CONNECTED: 'lost',
  TIMEOUT: 'cannotConnect',
  READ_NOT_ALLOWED: 'readFailed',
  READ_FAILED: 'readFailed',
  CANCELLED: 'unexpected',
};

export const problem = (code: ProblemCode): Problem => ({ code, remedy: REMEDY[code] });

export function errorCode(error: unknown): BleErrorCode | null {
  const code = typeof error === 'string' ? error : (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code in FROM_NATIVE ? (code as BleErrorCode) : null;
}

export function explain(error: unknown): Problem {
  const code = errorCode(error);
  return problem(code ? FROM_NATIVE[code] : 'unexpected');
}
