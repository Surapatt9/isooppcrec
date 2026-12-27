import { listDevices, readCapabilities } from '@/db/devices';
import { database } from '@/db/open';
import { MockInspector, type MockBand } from '@/devices/adapters/mockAdapter';
import { readHeartRate, sendsHeartRate } from '@/devices/heartRate';
import { STALE_MS } from '@/devices/liveHeartRate';
import { MajdomoLoopBluetoothEngine } from '@/devices/MajdomoLoopBluetoothEngine';

import { freshAppWithConsent } from '../support/app';

const full = (short: string) => `0000${short}-0000-1000-8000-00805f9b34fb`;
const HEART = { uuid: full('180d'), characteristics: [{ uuid: full('2a37'), properties: ['notify' as const] }] };
const FAMILY = { uuid: 'f0080001-0451-4000-b000-000000000000', characteristics: [] };
const band = (more: Partial<MockBand> = {}): MockBand => ({ id: 'one', name: 'LOOP', rssi: -58, companyIds: [0xf8f8], services: [FAMILY, HEART], values: {}, ...more });
const beat = (driver: MockInspector, ...bytes: number[]) => driver.emit('onHeartRate', { value: btoa(String.fromCharCode(...bytes)) });

async function connected(more: Partial<MockBand> = {}) {
  const driver = new MockInspector([band(more)]);
  const engine = new MajdomoLoopBluetoothEngine(driver);
  await engine.search(true);
  await engine.connect(driver.bands[0]!.id);
  return { driver, engine };
}
const stored = async () => (await database()).all<{ value: number; data_quality: string; origin: string }>('SELECT value, data_quality, origin FROM heart_rate_records ORDER BY measured_at');
/** รอจนเงื่อนไขเป็นจริง งานเขียนฐานข้อมูลทำต่อเบื้องหลังหลังรับค่า */
async function until(done: () => boolean | Promise<boolean>): Promise<void> {
  for (let i = 0; i < 200 && !(await done()); i++) await new Promise((r) => setImmediate(r));
  expect(await done()).toBe(true);
}

beforeEach(async () => {
  await freshAppWithConsent();
  jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'], now: new Date('2026-12-26T03:00:05.000Z') });
});
afterEach(() => jest.useRealTimers());

test('ถอดค่าตามข้อกำหนด Heart Rate Measurement และไม่เดาเมื่อข้อมูลไม่ครบ', () => {
  const read = (...bytes: number[]) => readHeartRate(Uint8Array.from(bytes));
  expect(read(0x00, 72)).toEqual({ bpm: 72, onSkin: null });
  expect(read(0x06, 72)).toEqual({ bpm: 72, onSkin: true });
  expect(read(0x04, 72)).toEqual({ bpm: 72, onSkin: false });
  expect(read(0x01, 0x2c, 0x01)).toEqual({ bpm: 300, onSkin: null });
  // มีพลังงานและช่วงระหว่างหัวใจเต้นต่อท้าย ไม่กระทบชีพจร
  expect(read(0x1e, 65, 0x10, 0x00, 0x00, 0x04)).toEqual({ bpm: 65, onSkin: true });
  expect(read(0x00, 0)).toEqual({ bpm: null, onSkin: null });
  expect([read(), read(0x00), read(0x01, 72)]).toEqual([null, null, null]);
  expect(sendsHeartRate([{ uuid: '180D', characteristics: [{ uuid: '2A37', properties: ['notify'] }] }])).toBe(true);
  expect(sendsHeartRate([{ uuid: '180D', characteristics: [{ uuid: '2A38', properties: ['read'] }] }])).toBe(false);
});

test('ไม่มีตัวเลขจนกว่าสายรัดจะส่งค่าจริง และบันทึกนาทีละหนึ่งค่าโดยไม่เฉลี่ย', async () => {
  const { driver, engine } = await connected();
  expect(engine.get().heart).toMatchObject({ status: 'ready', bpm: null });
  beat(driver, 0x06, 99);
  expect(engine.get().heart.bpm).toBeNull();

  await engine.startHeart();
  expect(engine.get().heart).toMatchObject({ status: 'on', bpm: null, waiting: 'signal', saved: 0 });
  beat(driver, 0x06, 72);
  beat(driver, 0x06, 90);
  expect(engine.get().heart).toMatchObject({ bpm: 90, waiting: null });
  await until(() => engine.get().heart.saved === 1);
  jest.setSystemTime(new Date('2026-12-26T03:01:05.000Z'));
  beat(driver, 0x00, 80);
  await until(() => engine.get().heart.saved === 2);
  expect(await stored()).toEqual([{ value: 72, data_quality: 'good', origin: 'device' }, { value: 80, data_quality: 'unknown', origin: 'device' }]);

  const db = await database();
  const [device] = await listDevices(db);
  await until(async () => (await readCapabilities(db, device!.id)).some((c) => c.capability === 'heart_rate' && c.status === 'PARTIALLY_SUPPORTED'));

  await engine.stopHeart();
  expect(engine.get().heart).toMatchObject({ status: 'ready', bpm: null, points: [] });
  expect(driver.calls.at(-1)).toBe('stopHeartRate');
});

test('ค่าเก่าเกินไป ไม่แนบผิว หรือวัดไม่ได้ ต้องไม่ค้างตัวเลขไว้', async () => {
  const { driver, engine } = await connected();
  await engine.startHeart();
  beat(driver, 0x06, 72);
  jest.advanceTimersByTime(STALE_MS);
  expect(engine.get().heart).toMatchObject({ status: 'on', bpm: null, waiting: 'signal' });
  beat(driver, 0x04, 72);
  expect(engine.get().heart).toMatchObject({ bpm: null, waiting: 'skin' });
  beat(driver, 0x06, 0);
  expect(engine.get().heart).toMatchObject({ bpm: null, waiting: 'signal' });
  await until(() => engine.get().heart.saved === 1);
  expect(await stored()).toHaveLength(1);
});

test('หลุดแล้วต่อใหม่ได้ วัดต่อเอง แต่ถ้าผู้ใช้ยกเลิกเองจะไม่วัดต่อ', async () => {
  const { driver, engine } = await connected();
  await engine.startHeart();
  beat(driver, 0x06, 72);
  driver.emit('onLink', { state: 'disconnected', reason: 'CONNECTION_LOST' });
  expect(engine.get()).toMatchObject({ state: 'Lost', heart: { bpm: null } });
  driver.emit('onLink', { state: 'connecting', round: 1, rounds: 3 });
  driver.emit('onLink', { state: 'connected' });
  await until(() => engine.get().heart.status === 'on');
  expect(driver.calls.filter((c) => c === 'startHeartRate')).toHaveLength(2);

  await engine.cancel();
  expect(engine.get().heart).toMatchObject({ status: 'none', bpm: null });
  await engine.search();
  await engine.connect('one');
  expect(engine.get().heart.status).toBe('ready');
});

test('ไม่มีช่องมาตรฐานก็บอกตรง ๆ และเครื่องที่ไม่มีหลักฐานว่าเป็นตระกูลเดียวกันไม่ถูกบันทึก', async () => {
  const { driver, engine } = await connected({ companyIds: [0x4c], services: [HEART] });
  await engine.startHeart();
  beat(driver, 0x06, 72);
  expect(engine.get().heart).toMatchObject({ bpm: 72, saved: null });
  expect(await stored()).toEqual([]);
  expect(await listDevices(await database())).toEqual([]);
  expect((await connected({ services: [FAMILY] })).engine.get().heart.status).toBe('unavailable');
});

test('เบราว์เซอร์ให้รหัสใหม่กับสายรัดเดิม: เปิดหน้าต่างเลือก แล้วยังเป็นเครื่องเดิมในรายการ', async () => {
  const inBrowser = (id: string) => {
    const driver = Object.assign(new MockInspector([band({ id })]), { choosesInSystem: true as const, remembers: async () => false });
    return { driver, engine: new MajdomoLoopBluetoothEngine(driver) };
  };
  const first = inBrowser('one');
  await first.engine.search();
  await first.engine.connect('one');
  const [paired] = await listDevices(await database());

  const again = inBrowser('two');
  await again.engine.reconnect({ id: paired!.id, name: 'LOOP' });
  expect(again.engine.get().state).toBe('Scanning');
  await again.engine.connect('two');
  expect(again.engine.get().device?.pairedId).toBe(paired!.id);
  expect((await listDevices(await database())).map((d) => d.id)).toEqual([paired!.id]);
});
