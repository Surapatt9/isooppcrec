import { listDiagnostics } from '@/db/diagnosticLogs';
import { listDevices } from '@/db/devices';
import { database } from '@/db/open';
import { explain } from '@/devices/connectionErrors';
import { canMove, isConnected, move, STATES } from '@/devices/connectionState';
import { MockAdapter, MockInspector, type MockBand } from '@/devices/adapters/mockAdapter';
import { familyGate, shortUuid } from '@/devices/gattServiceExplorer';
import { MajdomoLoopBluetoothEngine } from '@/devices/MajdomoLoopBluetoothEngine';
import { ingest } from '@/engine/ingest';

import { freshAppWithConsent, freshInstall, manualDraft } from '../support/app';
import { items } from '../support/secureStore';

const full = (short: string) => `0000${short.toLowerCase()}-0000-1000-8000-00805f9b34fb`;
const MAC = 'AA:BB:CC:DD:EE:FF';

const band = (more: Partial<MockBand> = {}): MockBand => ({
  id: MAC, name: 'LOOP', rssi: -58, companyIds: [0xf8f8],
  services: [
    { uuid: 'f0080001-0451-4000-b000-000000000000', characteristics: [{ uuid: 'f0080002-0451-4000-b000-000000000000', properties: ['notify'] }] },
    { uuid: full('180f'), characteristics: [{ uuid: full('2a19'), properties: ['read'] }] },
    { uuid: full('180a'), characteristics: [{ uuid: full('2a26'), properties: ['read'] }, { uuid: full('2a25'), properties: ['read'] }] },
  ],
  values: { '2A19': btoa(String.fromCharCode(82)), '2A26': btoa('00.77.02.05\0'), '2A25': btoa('SERIAL') },
  ...more,
});

// จำลองเฉพาะตัวตอบคำสั่ง ส่วน simulated เป็น false เพื่อตรวจการจำเครื่องลงฐานข้อมูล
function setup(...bands: MockBand[]) {
  const driver = new MockInspector(bands);
  const engine = new MajdomoLoopBluetoothEngine(driver);
  const states: string[] = [];
  engine.subscribe(() => {
    const { state } = engine.get();
    if (states.at(-1) !== state) states.push(state);
  });
  return { driver, engine, states };
}

beforeEach(freshInstall);

test('"เชื่อมต่อแล้ว" มีเฉพาะ Ready และ Syncing', () => {
  expect(STATES.filter(isConnected)).toEqual(['Ready', 'Syncing']);
  expect(() => move('Idle', 'Ready')).toThrow('Idle -> Ready');
  expect(canMove('Connecting', 'Ready')).toBe(false);
  expect(STATES.filter((s) => s !== 'Idle' && !canMove(s, 'Idle'))).toEqual([]);
});

test('ค้นหา เชื่อม และอ่านรายการช่อง โดยไม่มีคำสั่งเขียน', async () => {
  const { driver, engine, states } = setup(band(), band({ id: '11:22:33:44:55:66', name: 'หูฟัง', companyIds: [0x4c] }));
  await engine.search();
  expect(engine.get().found.map((d) => d.name)).toEqual(['LOOP', 'หูฟัง']);
  await engine.connect(MAC);

  expect(states).toEqual(['Idle', 'Scanning', 'Connecting', 'Verifying', 'ReadingCapabilities', 'Ready']);
  expect(engine.get().device).toMatchObject({ name: 'LOOP', rssi: -58, info: { battery: 82, firmware: '00.77.02.05' } });
  expect(driver.calls.filter((c) => !/^(startScan|connect|explore|read )/.test(c))).toEqual([]);
  expect(driver.calls.join()).not.toContain('2a25');

  const [stored] = await listDevices(await database());
  expect(stored).toMatchObject({ firmwareVersion: '00.77.02.05', lastBatteryPercent: 82 });
  // MAC อยู่ในที่เก็บกุญแจของเครื่องเท่านั้น ไม่อยู่ในฐานข้อมูลหรือบันทึก
  expect([...items.values()]).toContain(MAC);
  expect(JSON.stringify([stored, await listDiagnostics(await database())])).not.toContain(MAC);
});

test('เครื่องที่ไม่ส่งรหัสของตระกูลยังแสดง เครื่องที่น่าจะเป็น LOOP อยู่บนสุด และซ่อนเฉพาะเครื่องที่ไม่บอกชื่อ', async () => {
  const at = (n: number, more: Partial<MockBand>) => band({ id: `11:22:33:44:55:6${n}`, companyIds: [], ...more });
  // iPhone บอกเครื่องที่แอปอื่นต่ออยู่ แม้เครื่องนั้นหยุดประกาศแล้ว
  const { engine } = setup(at(1, { name: 'หูฟัง' }), at(2, { name: null }), at(3, { name: 'L-1', rssi: undefined, companyIds: undefined, connectedElsewhere: true }), band());
  await engine.search();
  expect(engine.get().found.map((d) => [d.name, d.veepooSignal, d.rssi])).toEqual([['L-1', null, null], ['LOOP', true, -58], ['หูฟัง', false, -58]]);
  await engine.search(true);
  expect(engine.get().found).toHaveLength(4);
  await engine.search(false, { id: 'x', name: 'หูฟัง' });
  expect(engine.get().found.map((d) => d.name)).toEqual(['L-1', 'LOOP', 'หูฟัง']);
});

test('แสดงทุกเครื่องเมื่อผู้ใช้ขอ และไม่จำเครื่องที่ไม่ใช่ตระกูล Veepoo', async () => {
  const other = band({ id: '11:22:33:44:55:66', name: 'หูฟัง', companyIds: [0x4c], services: [{ uuid: full('180f'), characteristics: [] }] });
  const { engine } = setup(other);
  await engine.search(true);
  await engine.connect(other.id);
  expect(engine.get()).toMatchObject({ state: 'Ready', device: { pairedId: null } });
  expect(await listDevices(await database())).toEqual([]);
});

test('หลุดแล้วต่อใหม่ตามรอบ ครบรอบแล้วหยุดรอผู้ใช้', async () => {
  const { driver, engine } = setup(band());
  await engine.search();
  await engine.connect(MAC);
  driver.emit('onLink', { state: 'disconnected', reason: 'CONNECTION_LOST', systemCode: 8 });
  expect(engine.get()).toMatchObject({ state: 'Lost', retry: { round: 1, rounds: 3, secondsLeft: 5 } });

  driver.emit('onLink', { state: 'connecting', round: 1, rounds: 3 });
  expect(engine.get().state).toBe('Connecting');
  driver.emit('onLink', { state: 'waiting', round: 2, rounds: 3, secondsLeft: 15 });
  expect(engine.get()).toMatchObject({ state: 'Lost', retry: { round: 2, secondsLeft: 15 } });

  driver.emit('onLink', { state: 'connecting', round: 3, rounds: 3 });
  driver.emit('onLink', { state: 'disconnected', reason: 'TIMEOUT' });
  expect(engine.get()).toMatchObject({ state: 'Lost', retry: null, problem: { code: 'cannotConnect', remedy: 'reconnect' } });
});

test('ต่อเครื่องเดิมได้โดยไม่ต้องสแกน และต้องค้นหาใหม่เมื่อรหัสหาย', async () => {
  const first = setup(band());
  await first.engine.search();
  await first.engine.connect(MAC);
  await first.engine.cancel();
  const [stored] = await listDevices(await database());

  const again = setup(band());
  await again.engine.reconnect({ id: stored!.id, name: 'LOOP' });
  expect(again.engine.get()).toMatchObject({ state: 'Ready', device: { pairedId: stored!.id } });
  expect(again.driver.calls).not.toContain('startScan');

  await again.engine.forget(stored!.id);
  expect(again.engine.get()).toMatchObject({ state: 'Idle', device: null });
  await again.engine.reconnect({ id: stored!.id, name: 'LOOP' });
  expect(again.engine.get().problem?.code).toBe('mustSearchAgain');
});

test('ไม่มีสิทธิ์ ปิดบลูทูธ เชื่อมไม่สำเร็จ และยกเลิก บอกสาเหตุตรงกับที่เกิด', async () => {
  const { driver, engine } = setup(band());
  driver.access = { permission: 'blocked', bluetooth: 'on' };
  await engine.search();
  expect(engine.get()).toMatchObject({ state: 'Idle', problem: { code: 'noPermission', remedy: 'openSettings' } });

  driver.access = { permission: 'granted', bluetooth: 'off' };
  await engine.search();
  expect(engine.get().problem?.code).toBe('bluetoothOff');

  driver.access = { permission: 'granted', bluetooth: 'on' };
  driver.emit('onBluetooth', { bluetooth: 'on' });
  await new Promise(process.nextTick);
  expect(engine.get()).toMatchObject({ state: 'Scanning', problem: null });

  driver.connectError = 'TIMEOUT';
  await engine.connect(MAC);
  expect(engine.get()).toMatchObject({ state: 'Lost', problem: { code: 'cannotConnect' } });
  await engine.cancel();
  expect(engine.get()).toMatchObject({ state: 'Idle', problem: null });
  expect(explain(new Error('อะไรก็ไม่รู้')).code).toBe('unexpected');
});

test('ชุดที่ไม่มีส่วน native ไม่แกล้งทำเป็นค้นหา', async () => {
  const engine = new MajdomoLoopBluetoothEngine(null);
  await engine.search();
  expect(engine.get()).toMatchObject({ state: 'Idle', problem: { code: 'notInBuild' } });
});

test('ด่าน 1 ต้องพบทั้งรหัสผู้ผลิตและ service ของ SDK', () => {
  const report = { name: null, info: {}, services: [{ uuid: 'F0080001-0451-4000-B000-000000000000', characteristics: [] }] };
  expect(familyGate(null)).toBe('notChecked');
  expect(familyGate({ ...report, companySeen: true })).toBe('passed');
  expect(familyGate({ ...report, companySeen: null })).toBe('partial');
  expect(familyGate({ ...report, services: [], companySeen: false })).toBe('notFound');
  expect(shortUuid(full('180d'))).toBe('180D');
});

test('ค่าจากอุปกรณ์จำลองเข้าฐานข้อมูลไม่ได้', async () => {
  jest.useFakeTimers();
  const values: unknown[] = [];
  const adapter = new MockAdapter();
  await adapter.startLive('heart_rate', (v) => values.push(v));
  jest.advanceTimersByTime(1000);
  await adapter.stopLive();
  jest.useRealTimers();
  expect(values).toMatchObject([{ origin: 'simulated' }]);

  await freshAppWithConsent();
  const result = await ingest([
    manualDraft('heart_rate', 70, 'bpm', '2026-12-26T01:00:00.000Z', { origin: 'simulated', sourcePlatform: 'majdomo_loop', connectionMethod: 'ble_gatt' }),
  ]);
  expect(result.inserted).toBe(0);
});
