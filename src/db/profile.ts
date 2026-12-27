// เจ้าของข้อมูล โปรไฟล์ เป้าหมาย หน่วยที่แสดง และแหล่งข้อมูลหลัก
import { newId } from '../engine/ids';
import type { DataType, SourcePlatform } from '../engine/record';
import { phoneTimezone, toUtc } from '../engine/time';
import type { Db } from './open';

export interface Profile {
  displayName: string | null;
  birthYear: number | null;
  sex: 'female' | 'male' | 'not_specified' | null;
  heightCm: number | null;
  timezone: string;
}

export interface Goals {
  steps: number;
  sleepMinutes: number;
  activeMinutes: number;
  activeCalories: number;
}

export interface Display {
  theme: 'dark' | 'light' | 'system';
  language: 'th' | 'en';
  calendar: 'buddhist' | 'gregorian';
  glucose: 'mg/dL' | 'mmol/L';
  weight: 'kg' | 'lb';
  distance: 'km' | 'mi';
  temperature: '°C' | '°F';
}

export type SourcePriority = Partial<Record<DataType, SourcePlatform[]>>;

export interface Preferences {
  goals: Goals;
  display: Display;
  sourcePriority: SourcePriority;
  cloudSync: boolean;
}

export const DEFAULTS: Preferences = {
  goals: { steps: 10_000, sleepMinutes: 480, activeMinutes: 30, activeCalories: 400 },
  display: {
    theme: 'dark', language: 'th', calendar: 'buddhist', glucose: 'mg/dL', weight: 'kg', distance: 'km', temperature: '°C',
  },
  sourcePriority: {},
  cloudSync: false,
};

/** รหัสเจ้าของข้อมูลสร้างในมือถือครั้งแรกที่เปิดแอป ไม่ใช่รหัสบัญชีบนคลาวด์ */
export async function ownerId(db: Db): Promise<string> {
  const found = await db.get<{ id: string }>('SELECT id FROM users LIMIT 1');
  if (found) return found.id;
  return db.transaction(async (tx) => {
    const again = await tx.get<{ id: string }>('SELECT id FROM users LIMIT 1');
    if (again) return again.id;
    const id = newId();
    const now = toUtc(Date.now());
    await tx.run('INSERT INTO users (id, created_at) VALUES (?, ?)', [id, now]);
    await tx.run('INSERT INTO user_profiles (user_id, timezone, updated_at) VALUES (?, ?, ?)', [id, phoneTimezone(), now]);
    await tx.run('INSERT INTO user_preferences (user_id, updated_at) VALUES (?, ?)', [id, now]);
    return id;
  });
}

export async function readProfile(db: Db): Promise<Profile> {
  await ownerId(db);
  const row = (await db.get<{
    display_name: string | null; birth_year: number | null; sex_for_calculation: Profile['sex']; height_cm: number | null; timezone: string;
  }>('SELECT * FROM user_profiles'))!;
  return {
    displayName: row.display_name, birthYear: row.birth_year, sex: row.sex_for_calculation, heightCm: row.height_cm,
    timezone: row.timezone,
  };
}

export async function saveProfile(db: Db, change: Partial<Profile>): Promise<void> {
  const next = { ...(await readProfile(db)), ...change };
  await db.run(
    'UPDATE user_profiles SET display_name = ?, birth_year = ?, sex_for_calculation = ?, height_cm = ?, timezone = ?, updated_at = ?',
    [next.displayName, next.birthYear, next.sex, next.heightCm, next.timezone, toUtc(Date.now())],
  );
}

export async function readPreferences(db: Db): Promise<Preferences> {
  await ownerId(db);
  const row = (await db.get<{ goals: string; display: string; source_priority: string; cloud_sync_enabled: number }>(
    'SELECT goals, display, source_priority, cloud_sync_enabled FROM user_preferences',
  ))!;
  return {
    goals: { ...DEFAULTS.goals, ...JSON.parse(row.goals) },
    display: { ...DEFAULTS.display, ...JSON.parse(row.display) },
    sourcePriority: JSON.parse(row.source_priority),
    cloudSync: row.cloud_sync_enabled === 1,
  };
}

export async function savePreferences(
  db: Db,
  change: { goals?: Partial<Goals>; display?: Partial<Display>; sourcePriority?: SourcePriority; cloudSync?: boolean },
): Promise<void> {
  const now = await readPreferences(db);
  await db.run(
    'UPDATE user_preferences SET goals = ?, display = ?, source_priority = ?, cloud_sync_enabled = ?, updated_at = ?',
    [
      JSON.stringify({ ...now.goals, ...change.goals }),
      JSON.stringify({ ...now.display, ...change.display }),
      JSON.stringify({ ...now.sourcePriority, ...change.sourcePriority }),
      (change.cloudSync ?? now.cloudSync) ? 1 : 0,
      toUtc(Date.now()),
    ],
  );
}

/** ใช้ตัดสินว่าค่าในเครื่องหรือบนคลาวด์ใหม่กว่า */
export async function updatedAt(db: Db): Promise<{ profile: string; preferences: string }> {
  await ownerId(db);
  return (await db.get('SELECT p.updated_at AS profile, r.updated_at AS preferences FROM user_profiles p JOIN user_preferences r USING (user_id)'))!;
}
