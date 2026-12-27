// บอกหน้าจอว่าข้อมูลในตารางใดเปลี่ยน หน้าจอจะอ่านใหม่เองโดยไม่ต้องรีเฟรช
type Listener = () => void;
const listeners = new Map<Listener, ReadonlySet<string> | null>();

/** ไม่ระบุตารางหมายถึงฟังทุกตาราง คืนฟังก์ชันสำหรับเลิกฟัง */
export function onChange(tables: readonly string[] | null, listener: Listener): () => void {
  listeners.set(listener, tables && new Set(tables));
  return () => listeners.delete(listener);
}

export function notifyChanged(tables: Iterable<string>): void {
  const changed = [...new Set(tables)];
  for (const [listener, wanted] of [...listeners]) {
    if (!wanted || changed.some((table) => wanted.has(table))) listener();
  }
}

/** ข้อมูลทั้งแอปเปลี่ยน เช่น หลังกู้คืนจากไฟล์สำรอง */
export function notifyAll(): void {
  for (const listener of [...listeners.keys()]) listener();
}
