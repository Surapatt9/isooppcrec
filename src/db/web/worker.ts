// worker ที่ถือฐานข้อมูลเข้ารหัส ที่เก็บบนดิสก์แบบอ่านเขียนทันทีใช้ได้ใน worker เท่านั้น และหน้าจอไม่สะดุดระหว่างอ่านข้อมูล
import './importMeta';

import * as SQLite from '@journeyapps/wa-sqlite';
import createModule from '@journeyapps/wa-sqlite/dist/mc-wa-sqlite.mjs';
import wasm from '@journeyapps/wa-sqlite/dist/mc-wa-sqlite.wasm';

import type { SqlValue } from '../storage';
import { DATABASE, DIRECTORY, Files, isPlain } from './files';
import type { Commands, Failure, Reply, Request } from './protocol';

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage(reply: Reply, transfer?: Transferable[]): void;
};

class Problem extends Error {
  constructor(readonly failure: Failure, message: string) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** หน้าต่างเดิมเพิ่งปิด ระบบอาจยังไม่ปล่อยไฟล์ทันที */
const PATIENCE = [100, 200, 400, 800, 1500];

let api: SQLiteAPI;
let files: Files;
let db: number | null = null;

async function openFiles(module: unknown): Promise<Files> {
  for (let i = 0; ; i++) {
    try {
      const vfs = new Files(DIRECTORY, module);
      await vfs.isReady();
      return vfs;
    } catch (error) {
      const { name, message } = error as Error;
      // ไฟล์ถูกเปิดค้างอยู่ที่อื่น ส่วนข้อผิดพลาดอื่นลองซ้ำก็ไม่หาย เช่น โหมดส่วนตัว
      if (name !== 'NoModificationAllowedError' && name !== 'InvalidStateError') throw new Problem('unsupported', message);
      if (i === PATIENCE.length) throw new Problem('busy', message);
      await sleep(PATIENCE[i]!);
    }
  }
}

async function query(sql: string, params: SqlValue[]): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for await (const statement of api.statements(db!, sql)) {
    params.forEach((value, i) => api.bind(statement, i + 1, value));
    const names = api.column_names(statement);
    while ((await api.step(statement)) === SQLite.SQLITE_ROW) {
      const row = api.row(statement);
      rows.push(Object.fromEntries(names.map((name, i) => [name, typeof row[i] === 'bigint' ? Number(row[i]) : row[i]])));
    }
  }
  return rows;
}

/** สร้างไฟล์จริงแล้วอ่านต้นไฟล์กลับ ถ้าไม่ได้เข้ารหัสต้องรู้ตั้งแต่ตอนที่ยังไม่มีข้อมูลสุขภาพ */
async function requireEncryption(isNew: boolean): Promise<void> {
  if (isNew) await query('CREATE TABLE probe (x); DROP TABLE probe;', []);
  const head = files.headOnDisk();
  if (!head || isPlain(head)) throw new Problem('not_encrypted', 'the database file is not encrypted');
}

const commands: { [K in keyof Commands]: (...args: Parameters<Commands[K]>) => Promise<ReturnType<Commands[K]>> } = {
  async start() {
    if (!files) {
      const module = await createModule({ locateFile: () => wasm });
      api = SQLite.Factory(module);
      files = await openFiles(module);
      api.vfs_register(files as unknown as SQLiteVFS, false);
      const wrapped = module.ccall('sqlite3mc_vfs_create', 'int', ['string', 'int'], [DIRECTORY, 1]);
      if (wrapped !== SQLite.SQLITE_OK) throw new Problem('not_encrypted', `cipher layer: ${wrapped}`);
    }
    return files.exists();
  },
  async open(key) {
    // แอปอาจถูกปิดหลังสร้างไฟล์แต่ก่อนเขียนหน้าแรก ไฟล์เปล่าจึงนับเป็นไฟล์ใหม่
    const isNew = !files.headOnDisk();
    db = await api.open_v2(DATABASE, SQLite.SQLITE_OPEN_READWRITE | SQLite.SQLITE_OPEN_CREATE, `multipleciphers-${DIRECTORY}`);
    try {
      // รูปแบบเดียวกับ SQLCipher 4 ของแอปในมือถือ ไฟล์สำรองจึงย้ายข้ามกันได้
      const [chosen] = await query("PRAGMA cipher = 'sqlcipher'", []);
      if (!chosen || Object.values(chosen)[0] !== 'sqlcipher') throw new Problem('not_encrypted', 'sqlcipher is not in this build');
      await query('PRAGMA legacy = 4', []);
      await query(`PRAGMA key = "x'${key}'"`, []);
      await requireEncryption(isNew);
    } catch (error) {
      await commands.close();
      // ไฟล์ที่เพิ่งสร้างและไม่ได้เข้ารหัสยังไม่มีข้อมูลใด ๆ
      if (isNew) files.jDelete(DATABASE, 1);
      throw error;
    }
  },
  async exec(sql) {
    await query(sql, []);
  },
  async run(sql, params) {
    await query(sql, params);
    return api.changes(db!);
  },
  all: (sql, params) => query(sql, params),
  async close() {
    if (db !== null) await api.close(db);
    db = null;
  },
  async remove() {
    await commands.close();
    for (const suffix of ['', '-journal']) files.jDelete(DATABASE + suffix, 1);
  },
  async put(path, bytes) {
    files.put(path, bytes);
  },
  async take(path) {
    return files.take(path);
  },
};

let queue: Promise<void> = Promise.resolve();
scope.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      const value = await (commands[data.name] as (...args: unknown[]) => Promise<unknown>)(...data.args);
      scope.postMessage({ id: data.id, ok: true, value }, value instanceof Uint8Array ? [value.buffer as ArrayBuffer] : []);
    } catch (error) {
      const failure = error instanceof Problem ? error.failure : 'sql';
      scope.postMessage({ id: data.id, ok: false, failure, message: error instanceof Error ? error.message : String(error) });
    }
  });
};
