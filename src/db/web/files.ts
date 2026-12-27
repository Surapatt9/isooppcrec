// ที่เก็บไฟล์ของ SQLite ในเบราว์เซอร์: ฐานข้อมูลอยู่บนดิสก์ส่วนตัวของเว็บ (OPFS) อย่างอื่นอยู่ในหน่วยความจำ
//
// ไฟล์สำรองกับฐานข้อมูลหลักต้องอยู่ใน VFS เดียวกัน ถ้าแยกคนละตัว SQLite3 Multiple Ciphers จะเขียนไฟล์ที่ ATTACH … KEY
// ออกมาโดยไม่เข้ารหัสและไม่แจ้งข้อผิดพลาด (ทดสอบกับรุ่น 2.3.3) จึงรวมสองที่เก็บไว้ในคลาสนี้
import { AccessHandlePoolVFS } from '@journeyapps/wa-sqlite/src/examples/AccessHandlePoolVFS.js';

// ชื่อเดิมก่อนแอปเปลี่ยนชื่อเป็น isoop ถ้าเปลี่ยนตาม แอปจะหาข้อมูลเดิมไม่พบ
export const DIRECTORY = 'loop-health';
export const DATABASE = '/loop-health.db';

const OK = 0;
const CANTOPEN = 14;
const SHORT_READ = 522;
const CREATE = 0x4;
const DELETE_ON_CLOSE = 0x8;

interface MemoryFile {
  bytes: Uint8Array<ArrayBuffer>;
  size: number;
}

const HEADER = 'SQLite format 3';
/** ไฟล์ SQLite ที่เข้ารหัสแล้วเริ่มด้วยค่าสุ่ม ไม่ใช่ข้อความนี้ */
export const isPlain = (bytes: Uint8Array): boolean => String.fromCharCode(...bytes.subarray(0, HEADER.length)) === HEADER;

export class Files extends AccessHandlePoolVFS {
  private readonly memory = new Map<string, MemoryFile>();
  private readonly open = new Map<number, { file: MemoryFile; path: string; flags: number }>();

  /** ฐานข้อมูลและบันทึกย้อนกลับของมันเท่านั้นที่ลงดิสก์ ไฟล์ชั่วคราวของ SQLite ไม่ได้เข้ารหัสจึงห้ามลงดิสก์ */
  private static onDisk(name: string | null): boolean {
    return !!name && Files.path(name).startsWith(DATABASE);
  }
  private static path(name: string): string {
    return new URL(name, 'file://localhost/').pathname;
  }

  put(path: string, bytes: Uint8Array<ArrayBuffer>): void {
    this.memory.set(path, { bytes, size: bytes.byteLength });
  }
  take(path: string): Uint8Array<ArrayBuffer> | null {
    const file = this.memory.get(path);
    this.memory.delete(path);
    return file ? file.bytes.slice(0, file.size) : null;
  }

  /** อ่านต้นไฟล์ฐานข้อมูลตามที่อยู่บนดิสก์จริง null เมื่อยังไม่มีไฟล์ */
  headOnDisk(): Uint8Array | null {
    const id = -1;
    const flags = new DataView(new ArrayBuffer(4));
    if (!this.exists() || super.jOpen(DATABASE, id, 0x100 | 0x2, flags) !== OK) return null;
    const head = new Uint8Array(16);
    const read = super.jRead(id, head, 0);
    super.jClose(id);
    return read === OK ? head : null;
  }
  exists(): boolean {
    const found = new DataView(new ArrayBuffer(4));
    super.jAccess(DATABASE, 0, found);
    return found.getInt32(0, true) === 1;
  }

  override jOpen(name: string | null, id: number, flags: number, out: DataView): number {
    if (Files.onDisk(name)) return super.jOpen(name, id, flags, out);
    const path = name ? Files.path(name) : `/temporary-${id}-${this.memory.size}`;
    let file = this.memory.get(path);
    if (!file) {
      if (!(flags & CREATE)) return CANTOPEN;
      file = { bytes: new Uint8Array(0), size: 0 };
      this.memory.set(path, file);
    }
    this.open.set(id, { file, path, flags });
    out.setInt32(0, flags, true);
    return OK;
  }

  override jClose(id: number): number {
    const known = this.open.get(id);
    if (!known) return super.jClose(id);
    this.open.delete(id);
    if (known.flags & DELETE_ON_CLOSE) this.memory.delete(known.path);
    return OK;
  }

  override jRead(id: number, data: Uint8Array, offset: number): number {
    const file = this.open.get(id)?.file;
    if (!file) return super.jRead(id, data, offset);
    const part = file.bytes.subarray(Math.min(offset, file.size), Math.min(offset + data.byteLength, file.size));
    data.set(part);
    if (part.byteLength === data.byteLength) return OK;
    data.fill(0, part.byteLength);
    return SHORT_READ;
  }

  override jWrite(id: number, data: Uint8Array, offset: number): number {
    const file = this.open.get(id)?.file;
    if (!file) return super.jWrite(id, data, offset);
    const end = offset + data.byteLength;
    if (end > file.bytes.byteLength) {
      const larger = new Uint8Array(Math.max(end, file.bytes.byteLength * 2));
      larger.set(file.bytes);
      file.bytes = larger;
    }
    // data เป็น Proxy ของหน่วยความจำ WebAssembly ถ้าไม่เรียก subarray ก่อน set จะคัดลอกได้แต่ค่าศูนย์
    file.bytes.set(data.subarray(), offset);
    file.size = Math.max(file.size, end);
    return OK;
  }

  override jTruncate(id: number, size: number): number {
    const file = this.open.get(id)?.file;
    if (!file) return super.jTruncate(id, size);
    file.bytes.fill(0, size, file.size);
    file.size = Math.min(file.size, size);
    return OK;
  }

  override jSync(id: number, flags: number): number {
    return this.open.has(id) ? OK : super.jSync(id, flags);
  }

  override jFileSize(id: number, size: DataView): number {
    const file = this.open.get(id)?.file;
    if (!file) return super.jFileSize(id, size);
    size.setBigInt64(0, BigInt(file.size), true);
    return OK;
  }

  override jAccess(name: string, flags: number, result: DataView): number {
    if (Files.onDisk(name)) return super.jAccess(name, flags, result);
    result.setInt32(0, this.memory.has(Files.path(name)) ? 1 : 0, true);
    return OK;
  }

  override jDelete(name: string, syncDir: number): number {
    if (Files.onDisk(name)) return super.jDelete(name, syncDir);
    this.memory.delete(Files.path(name));
    return OK;
  }
}
