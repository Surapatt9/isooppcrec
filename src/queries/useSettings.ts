// โปรไฟล์ เป้าหมาย หน่วย ธีม และภาษา
import { notifyChanged } from '@/db/changes';
import { database } from '@/db/open';
import { DEFAULTS, readPreferences, readProfile, savePreferences, saveProfile, type Display, type Goals, type Preferences, type Profile } from '@/db/profile';
import { setDisplay } from '@/i18n';
import { useLive, type Live } from './useLive';

export type { Display, Goals, Profile } from '@/db/profile';
export const DEFAULT_GOALS = DEFAULTS.goals;

export interface Settings {
  profile: Profile;
  preferences: Preferences;
}

export function useSettings(): Live<Settings> {
  return useLive(['user_profiles', 'user_preferences'], '', async () => {
    const db = await database();
    return { profile: await readProfile(db), preferences: await readPreferences(db) };
  });
}

export async function changeGoals(goals: Partial<Goals>): Promise<void> {
  await savePreferences(await database(), { goals });
  notifyChanged(['user_preferences']);
}

export async function changeDisplay(change: Partial<Display>): Promise<void> {
  const db = await database();
  await savePreferences(db, { display: change });
  setDisplay((await readPreferences(db)).display);
  notifyChanged(['user_preferences']);
}

export async function changeProfile(change: Partial<Pick<Profile, 'displayName' | 'birthYear' | 'sex' | 'heightCm'>>): Promise<void> {
  await saveProfile(await database(), change);
  notifyChanged(['user_profiles']);
}

export const HEIGHT_RANGE = [80, 250] as const;
/** ช่วงปีเกิด ค.ศ. ที่รับ อายุไม่เกิน 126 ปี */
export const birthYears = (now = new Date().getFullYear()): readonly [number, number] => [now - 126, now];

/** รับได้ทั้งปี พ.ศ. และ ค.ศ. เพราะสองช่วงไม่ทับกัน คืนเป็นปี ค.ศ. หรือ null เมื่อเป็นไปไม่ได้ */
export function readBirthYear(typed: number | null): number | null {
  if (typed === null || !Number.isInteger(typed)) return null;
  const [first, last] = birthYears();
  const year = typed > last ? typed - 543 : typed;
  return year >= first && year <= last ? year : null;
}
