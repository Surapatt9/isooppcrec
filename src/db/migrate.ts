import { init } from './migrations/0001_init';
import type { Db } from './open';

/** ลำดับในรายการคือเลขเวอร์ชัน ห้ามแก้ของเดิม ให้เพิ่มไฟล์ใหม่ต่อท้าย */
const MIGRATIONS: ((db: Db) => Promise<void>)[] = [init];

export const SCHEMA_VERSION = MIGRATIONS.length;

/** ข้อมูลมาจากแอปรุ่นใหม่กว่า ต้องอัปเดตแอปก่อน ไม่แตะข้อมูลเดิม */
export class NewerDatabaseError extends Error {
  override name = 'NewerDatabaseError';
}

export async function migrate(db: Db): Promise<void> {
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  const from = row?.user_version ?? 0;
  if (from > SCHEMA_VERSION) throw new NewerDatabaseError(`database ${from}, app ${SCHEMA_VERSION}`);
  for (let version = from; version < SCHEMA_VERSION; version++) {
    await db.transaction(async (tx) => {
      await MIGRATIONS[version]!(tx);
      await tx.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
