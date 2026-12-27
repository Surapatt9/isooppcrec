// ตัวแทน expo-file-system: ใช้ไฟล์จริงในโฟลเดอร์ชั่วคราว
import fs from 'fs';
import path from 'path';

// TEST_PHONE แยกที่เก็บของมือถือแต่ละเครื่องเมื่อทดสอบการซิงก์สองเครื่อง
const root = path.join(process.env.TMPDIR ?? '/tmp', `isoop-test-${process.pid}${process.env.TEST_PHONE ?? ''}`);
const toPath = (uri: string) => (uri.startsWith('file://') ? decodeURIComponent(uri.slice(7)) : uri);
const join = (parts: (string | { uri: string })[]) => parts.map((p) => toPath(typeof p === 'string' ? p : p.uri)).reduce((a, b) => path.join(a, b));

export class Directory {
  readonly uri: string;
  constructor(...parts: (string | { uri: string })[]) {
    this.uri = `file://${join(parts)}`;
  }
  get exists() {
    return fs.existsSync(toPath(this.uri));
  }
  create() {
    fs.mkdirSync(toPath(this.uri), { recursive: true });
  }
  delete() {
    fs.rmSync(toPath(this.uri), { recursive: true });
  }
}

export class File {
  readonly uri: string;
  constructor(...parts: (string | { uri: string })[]) {
    this.uri = `file://${join(parts)}`;
  }
  get name() {
    return path.basename(toPath(this.uri));
  }
  get exists() {
    return fs.existsSync(toPath(this.uri));
  }
  create() {
    fs.mkdirSync(path.dirname(toPath(this.uri)), { recursive: true });
    fs.writeFileSync(toPath(this.uri), '');
  }
  write(content: string | Uint8Array) {
    fs.mkdirSync(path.dirname(toPath(this.uri)), { recursive: true });
    fs.writeFileSync(toPath(this.uri), content);
  }
  async bytes() {
    return new Uint8Array(fs.readFileSync(toPath(this.uri)));
  }
  async text() {
    return fs.readFileSync(toPath(this.uri), 'utf8');
  }
  delete() {
    fs.rmSync(toPath(this.uri));
  }
  moveSync(to: File) {
    fs.renameSync(toPath(this.uri), toPath(to.uri));
  }
}

export const Paths = { cache: new Directory(root, 'cache'), document: new Directory(root, 'documents') };
export const TEST_ROOT = root;
