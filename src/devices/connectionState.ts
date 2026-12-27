// สถานะ 9 แบบของการเชื่อมต่อ และทางที่เปลี่ยนถึงกันได้ (DEVICE_INTEGRATION หัวข้อ 5)
export const STATES = [
  'Idle', 'Scanning', 'Connecting', 'Verifying', 'ReadingCapabilities', 'Ready', 'Syncing', 'Rejected', 'Lost',
] as const;
export type ConnectionState = (typeof STATES)[number];

// ทุกสถานะกลับไป Idle ได้ เพราะผู้ใช้กดยกเลิกได้ตลอด
const NEXT: Record<ConnectionState, readonly ConnectionState[]> = {
  Idle: ['Scanning', 'Connecting'],
  Scanning: ['Idle', 'Connecting'],
  Connecting: ['Idle', 'Verifying', 'Lost'],
  Verifying: ['Idle', 'ReadingCapabilities', 'Rejected', 'Lost'],
  ReadingCapabilities: ['Idle', 'Ready', 'Lost'],
  Ready: ['Idle', 'Syncing', 'Lost'],
  Syncing: ['Idle', 'Ready', 'Lost'],
  Rejected: ['Idle'],
  Lost: ['Idle', 'Connecting'],
};

export class InvalidTransitionError extends Error {
  override name = 'InvalidTransitionError';
}

export const canMove = (from: ConnectionState, to: ConnectionState): boolean => NEXT[from].includes(to);

export function move(from: ConnectionState, to: ConnectionState): ConnectionState {
  if (!canMove(from, to)) throw new InvalidTransitionError(`${from} -> ${to}`);
  return to;
}

/** จุดเดียวที่ตัดสินว่าหน้าจอใช้คำว่า "เชื่อมต่อแล้ว" ได้หรือไม่ */
export const isConnected = (state: ConnectionState): boolean => state === 'Ready' || state === 'Syncing';

export const isConnecting = (state: ConnectionState): boolean =>
  state === 'Connecting' || state === 'Verifying' || state === 'ReadingCapabilities';
