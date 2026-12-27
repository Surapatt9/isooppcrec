// เปิดฐานข้อมูลเข้ารหัสของแอป ถ้าเข้ารหัสไม่ได้จะหยุดทันที ไม่ยอมบันทึกแบบไม่เข้ารหัส
import { KeyLostError } from './errors';
import { createKey, deleteKey, readKey } from './key';
import { migrate } from './migrate';
import { claimStorage, openStorage, removeStorage, SETUP, storageExists, type Engine, type SqlValue } from './storage';

export { onStorageLost, takeOverStorage, type SqlValue } from './storage';
export * from './errors';

export interface Db {
  /** คืนจำนวนแถวที่เปลี่ยน */
  run(sql: string, params?: SqlValue[]): Promise<number>;
  all<Row>(sql: string, params?: SqlValue[]): Promise<Row[]>;
  get<Row>(sql: string, params?: SqlValue[]): Promise<Row | null>;
  exec(sql: string): Promise<void>;
  /** ทำทั้งชุดหรือไม่ทำเลย ใช้ db ที่ส่งเข้าไปในงานเท่านั้น */
  transaction<Result>(work: (tx: Db) => Promise<Result>): Promise<Result>;
}

class Connection implements Db {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly engine: Engine) {}

  // ทุกงานใช้การเชื่อมต่อเดียวร่วมกัน คำสั่งอื่นที่แทรกเข้ามาระหว่าง transaction จะกลายเป็นส่วนหนึ่งของมัน จึงให้ทุกงานต่อคิว
  private inTurn<Result>(work: () => Promise<Result>): Promise<Result> {
    const turn = this.queue.then(work, work);
    this.queue = turn.catch(() => undefined);
    return turn;
  }

  private readonly direct: Db = {
    run: (sql, params = []) => this.engine.run(sql, params),
    all: (sql, params = []) => this.engine.all(sql, params),
    get: async <Row>(sql: string, params: SqlValue[] = []) => (await this.engine.all<Row>(sql, params))[0] ?? null,
    exec: (sql) => this.engine.exec(sql),
    transaction: (work) => work(this.direct),
  };

  run = (sql: string, params?: SqlValue[]) => this.inTurn(() => this.direct.run(sql, params));
  all = <Row>(sql: string, params?: SqlValue[]) => this.inTurn(() => this.direct.all<Row>(sql, params));
  get = <Row>(sql: string, params?: SqlValue[]) => this.inTurn(() => this.direct.get<Row>(sql, params));
  exec = (sql: string) => this.inTurn(() => this.direct.exec(sql));

  transaction = <Result>(work: (tx: Db) => Promise<Result>) =>
    this.inTurn(async () => {
      await this.engine.exec('BEGIN');
      try {
        const result = await work(this.direct);
        await this.engine.exec('COMMIT');
        return result;
      } catch (error) {
        // บางข้อผิดพลาดทำให้ SQLite ย้อนกลับเองแล้ว สาเหตุเดิมสำคัญกว่า
        await this.engine.exec('ROLLBACK').catch(() => undefined);
        throw error;
      }
    });

  close = () => this.inTurn(() => this.engine.close());
}

async function connect(key: string): Promise<Connection> {
  const db = new Connection(await openStorage(key));
  try {
    try {
      await db.get('SELECT count(*) AS n FROM sqlite_master');
    } catch {
      throw new KeyLostError('the stored key does not open this database');
    }
    await db.exec(`PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON; ${SETUP}`);
    await migrate(db);
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}

async function open(): Promise<Connection> {
  // จองก่อนอ่านกุญแจ สองหน้าต่างที่เปิดครั้งแรกพร้อมกันจะได้ไม่สร้างกุญแจทับกัน
  await claimStorage();
  let key = await readKey();
  if (!key) {
    if (await storageExists()) throw new KeyLostError('the database exists but its key does not');
    key = await createKey();
  }
  return connect(key);
}

let current: Promise<Connection> | null = null;

/** ฐานข้อมูลของแอป เปิดครั้งแรกแล้วใช้ตัวเดิม */
export function database(): Promise<Db> {
  if (!current) {
    current = open();
    current.catch(() => {
      current = null;
    });
  }
  return current;
}

export async function closeDatabase(): Promise<void> {
  const open = current;
  current = null;
  await (await open?.catch(() => null))?.close();
}

/** ลบไฟล์ข้อมูลและกุญแจทั้งหมดออกจากเครื่อง ย้อนกลับไม่ได้ */
export async function destroyDatabase(): Promise<void> {
  await closeDatabase();
  await removeStorage();
  await deleteKey();
}
