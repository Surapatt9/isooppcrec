import fs from 'fs';

import { closeDatabase } from '@/db/open';
import { newId } from '@/engine/ids';
import type { DataType, Draft } from '@/engine/record';
import { grantConsent } from '@/privacy/consents';

import { TEST_ROOT } from './files';
import { items } from './secureStore';
import { build } from './sqlite';

/** เริ่มเหมือนเพิ่งติดตั้งแอป */
export async function freshInstall(): Promise<void> {
  await closeDatabase();
  fs.rmSync(TEST_ROOT, { recursive: true, force: true });
  items.clear();
  build.hasSqlCipher = true;
}

export async function freshAppWithConsent(): Promise<void> {
  await freshInstall();
  await grantConsent('process_health_data');
}

const NO_DETAILS = {} as never;

/** ค่าที่กรอกเองหนึ่งค่า ใช้เฉพาะในการทดสอบ */
export function manualDraft<T extends DataType>(dataType: T, value: number | null, unit: string, utc: string, more: Partial<Draft<T>> = {}): Draft<T> {
  return {
    dataType, value, unit, at: { utc }, timezone: 'Asia/Bangkok', origin: 'manual', sourcePlatform: 'manual', connectionMethod: 'manual',
    dedupe: { kind: 'manual', entryId: newId() }, details: NO_DETAILS, ...more,
  };
}
