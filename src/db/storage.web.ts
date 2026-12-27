// ที่เก็บฐานข้อมูลในเบราว์เซอร์: SQLite เข้ารหัสใน worker เก็บลงดิสก์ส่วนตัวของเว็บ และเปิดได้ทีละหน้าต่าง
import { EncryptionMissingError, NoStorageError, OpenElsewhereError } from './errors';
import type { Commands, Failure, Reply, Request } from './web/protocol';

export type SqlValue = string | number | null;

export interface Engine {
  exec(sql: string): Promise<void>;
  run(sql: string, params: SqlValue[]): Promise<number>;
  all<Row>(sql: string, params: SqlValue[]): Promise<Row[]>;
  close(): Promise<void>;
}

/** ไม่ใช้ WAL เพราะเปิดได้ทีละหน้าต่างอยู่แล้ว ค่าชั่วคราวของ SQLite ไม่เข้ารหัสจึงอยู่ในหน่วยความจำเท่านั้น */
export const SETUP = 'PRAGMA journal_mode = DELETE; PRAGMA temp_store = MEMORY; PRAGMA cache_size = -8000;';

const FAILURES: Record<Exclude<Failure, 'sql'>, new (message?: string) => Error> = {
  busy: OpenElsewhereError, unsupported: NoStorageError, not_encrypted: EncryptionMissingError,
};

class Link {
  private readonly worker = new Worker(new URL('./web/worker', window.location.href));
  private readonly waiting = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
  private last = 0;
  private broken: Error | null = null;

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      const job = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.ok) job?.resolve(data.value);
      else job?.reject(data.failure === 'sql' ? new Error(data.message) : new FAILURES[data.failure](data.message));
    };
    // worker เองเปิดไม่ได้ เช่น ไฟล์ของแอปรุ่นเก่าหายไป
    this.worker.onerror = () => this.stop(new Error('database_worker_failed'));
  }

  call<K extends keyof Commands>(name: K, ...args: Parameters<Commands[K]>): Promise<ReturnType<Commands[K]>> {
    if (this.broken) return Promise.reject(this.broken);
    return new Promise((resolve, reject) => {
      const id = ++this.last;
      this.waiting.set(id, { resolve: resolve as (value: unknown) => void, reject });
      this.worker.postMessage({ id, name, args } as Request);
    });
  }

  stop(reason: Error): void {
    this.broken = reason;
    this.worker.terminate();
    for (const job of this.waiting.values()) job.reject(reason);
    this.waiting.clear();
  }
}

const LOCK = 'loop-health.database';
/** โหลดหน้าใหม่แล้วหน้าเดิมอาจยังไม่ปล่อยทันที */
const WAIT_MS = 2000;

let link: Link | null = null;
let held = false;
const lostListeners = new Set<() => void>();

export function onStorageLost(listener: () => void): () => void {
  lostListeners.add(listener);
  return () => lostListeners.delete(listener);
}

function hold(options: LockOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    navigator.locks
      .request(LOCK, options, () => {
        held = true;
        resolve();
        // ถือไว้จนกว่าหน้าต่างจะปิดหรือมีหน้าต่างอื่นขอใช้แทน
        return new Promise<never>(() => {});
      })
      .catch((error: Error) => {
        if (!held) return reject(error);
        held = false;
        link?.stop(new OpenElsewhereError('another window took over'));
        link = null;
        lostListeners.forEach((l) => l());
      });
  });
}

export async function claimStorage(): Promise<void> {
  if (held) return;
  if (!navigator.locks || !navigator.storage?.getDirectory || typeof Worker !== 'function') throw new NoStorageError('missing browser features');
  await hold({ signal: AbortSignal.timeout(WAIT_MS) }).catch(() => {
    throw new OpenElsewhereError('the app is open in another window');
  });
}

/** ผู้ใช้สั่งให้ใช้หน้าต่างนี้แทน หน้าต่างเดิมจะปิดฐานข้อมูลของมันทันที */
export async function takeOverStorage(): Promise<void> {
  if (!held) await hold({ steal: true });
}

async function started(): Promise<{ link: Link; exists: boolean }> {
  link ??= new Link();
  const current = link;
  try {
    return { link: current, exists: await current.call('start') };
  } catch (error) {
    current.stop(error as Error);
    if (link === current) link = null;
    throw error;
  }
}

export const storageExists = async (): Promise<boolean> => (await started()).exists;

export async function openStorage(key: string): Promise<Engine> {
  const { link: worker } = await started();
  await worker.call('open', key);
  return {
    exec: (sql) => worker.call('exec', sql),
    run: (sql, params) => worker.call('run', sql, params),
    all: <Row>(sql: string, params: SqlValue[]) => worker.call('all', sql, params) as Promise<Row[]>,
    close: () => worker.call('close'),
  };
}

export async function removeStorage(): Promise<void> {
  await claimStorage();
  await (await started()).link.call('remove');
}

/** ไฟล์ในหน่วยความจำของ worker ใช้กับไฟล์สำรองเท่านั้น ชื่อขึ้นต้นด้วย / */
export const memoryFiles = {
  put: async (path: string, bytes: Uint8Array<ArrayBuffer>): Promise<void> => (await started()).link.call('put', path, bytes),
  take: async (path: string): Promise<Uint8Array<ArrayBuffer> | null> => (await started()).link.call('take', path),
};
