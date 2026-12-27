import { LOCAL_ONLY_TABLES } from '@/db/migrations/0001_init';
import { DETAIL_COLUMNS } from '@/db/healthRecords';
import { database, type Db } from '@/db/open';
import { ownerId } from '@/db/profile';
import { addConsent } from '@/db/consents';

import { freshInstall } from '../support/app';
import { cloudColumns } from '../support/schema';

let db: Db;
let owner: string;
beforeEach(async () => {
  await freshInstall();
  db = await database();
  owner = await ownerId(db);
});

const columnsOf = async (table: string) => (await db.all<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`)).map((c) => c.name);

test('ตารางและคอลัมน์ในมือถือตรงกับบนคลาวด์ทั้ง 31 ตาราง', async () => {
  const cloud = [...cloudColumns()].filter(([name]) => name.startsWith('public.'));
  expect(cloud).toHaveLength(31);
  for (const [name, columns] of cloud) {
    expect({ name, columns: (await columnsOf(name.replace('public.', ''))).sort() }).toEqual({ name, columns: [...columns].sort() });
  }
  const local = (await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map((t) => t.name);
  expect(local.filter((t) => !cloud.some(([name]) => name === `public.${t}`)).sort()).toEqual([...LOCAL_ONLY_TABLES].sort());
});

test('โค้ดอ่านและเขียนครบทุกคอลัมน์เฉพาะของแต่ละตาราง', async () => {
  const template = cloudColumns().get('private.record_template')!;
  for (const [table, kinds] of Object.entries(DETAIL_COLUMNS)) {
    expect((await columnsOf(table)).filter((c) => !template.includes(c)).sort()).toEqual(Object.keys(kinds).sort());
  }
});

const NOW = '2026-12-26T00:00:00.000Z';
const insert = (table: string, row: Record<string, unknown>) => {
  const base = {
    id: `${Math.random()}`, user_id: owner, unit: 'x', measured_at: NOW, timezone: 'Asia/Bangkok', origin: 'manual', source_platform: 'manual',
    connection_method: 'manual', dedupe_key: `${Math.random()}`, imported_at: NOW, created_at: NOW, updated_at: NOW, ...row,
  };
  const keys = Object.keys(base);
  return db.run(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, Object.values(base) as never);
};
const glucose = { data_type: 'blood_glucose', value: 98, unit: 'mg/dL', specimen: 'capillary_blood' };
const score = { origin: 'computed', source_platform: 'loop_health', formula_version: '1', contributors: '{}', derived_from: '["a"]' };

test('ฐานข้อมูลในมือถือปฏิเสธเอง แม้โค้ดส่วนอื่นผิดพลาด', async () => {
  await expect(insert('blood_glucose_records', glucose)).resolves.toBe(1);
  const forbidden: [string, Record<string, unknown>][] = [
    ['blood_glucose_records', { ...glucose, source_platform: 'majdomo_loop', origin: 'device' }],
    ['blood_glucose_records', { ...glucose, origin: 'computed', derived_from: '["a"]' }],
    ['ecg_records', { data_type: 'ecg', unit: 'uV', sample_rate_hz: 250, duration_seconds: 30, origin: 'computed', derived_from: '["a"]' }],
    ['heart_rate_records', { data_type: 'heart_rate', value: 72, unit: 'bpm', origin: 'simulated' }],
    ['hrv_records', { data_type: 'hrv', value: 52, unit: 'ms' }],
    ['hrv_records', { data_type: 'hrv', unit: 'ms', method: 'rr_series' }],
    ['score_records', { ...score, derived_from: null, data_type: 'sleep_score', value: 80, unit: 'score', inputs_complete: 1 }],
    ['score_records', { ...score, data_type: 'health_score', value: 80, unit: 'score', inputs_complete: 0 }],
    ['activity_records', { data_type: 'steps', value: 5, unit: 'count', source_platform: 'strava' }],
    ['heart_rate_records', { data_type: 'heart_rate', value: 72, unit: 'bpm', origin: 'device' }],
    ['heart_rate_records', { data_type: 'heart_rate', value: 72, unit: 'bpm', measured_at: '2026-12-26 07:00' }],
    ['heart_rate_records', { data_type: 'heart_rate', value: 72, unit: 'bpm', user_id: 'someone-else' }],
  ];
  for (const [table, row] of forbidden) await expect(insert(table, row)).rejects.toThrow(/constraint/i);
  await expect(insert('score_records', { ...score, data_type: 'health_score', value: 74, unit: 'score', inputs_complete: 1 })).resolves.toBe(1);
});

test('ความยินยอมแก้และลบย้อนหลังไม่ได้', async () => {
  await addConsent(db, 'cloud_sync', true, '1');
  await expect(db.run('UPDATE consents SET granted = 0')).rejects.toThrow('append-only');
  await expect(db.run('DELETE FROM consents')).rejects.toThrow('append-only');
});

test('แคช Strava เกิน 7 วันและ CONFIRMED ที่ไม่มีหลักฐานถูกปฏิเสธ', async () => {
  const cache = (expires: string) =>
    db.run("INSERT INTO strava_activity_cache VALUES (?, ?, '{}', ?, ?)", [owner, Math.floor(Math.random() * 1e9), NOW, expires]);
  await expect(cache('2027-01-02T00:00:00.000Z')).resolves.toBe(1);
  await expect(cache('2027-01-03T00:00:00.000Z')).rejects.toThrow(/constraint/i);
  await db.run("INSERT INTO devices (id, user_id, adapter, hardware_id_hash, paired_at) VALUES ('d', ?, 'x', 'h', ?)", [owner, NOW]);
  await expect(db.run("INSERT INTO device_capabilities (device_id, user_id, capability, status) VALUES ('d', ?, 'heart_rate', 'CONFIRMED')", [owner])).rejects.toThrow(/constraint/i);
});
