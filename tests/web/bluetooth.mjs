// ตรวจสอบสายรัดและวัดชีพจรสดในเบราว์เซอร์ ใช้อุปกรณ์จำลองที่อยู่ในการทดสอบเท่านั้น ยังไม่เคยทดสอบกับ MAJDOMO LOOP จริง
import assert from 'node:assert/strict';
import { run } from './_app.mjs';

/** เบราว์เซอร์ที่มีสายรัดหนึ่งเครื่อง จดทุกคำสั่งที่แอปเรียก และไม่มีคำสั่งเขียนให้ใช้ รับค่าต่อเนื่องได้เฉพาะช่องชีพจรมาตรฐาน */
const fake = ({ services, pick = 'device', available = true }) => {
  const calls = [];
  const listeners = {};
  const uuid = (id) => (typeof id === 'number' ? `0000${id.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb` : id);
  const text = (value) => new DataView(new TextEncoder().encode(value).buffer);
  let asked = [];
  const denied = (name, message) => Object.assign(new Error(message), { name });
  const heart = new Set();
  const isHeart = (id) => uuid(id) === uuid(0x2a37);
  const characteristic = (id, props, value) => new Proxy({
    uuid: uuid(id), properties: { read: false, write: false, notify: false, writeWithoutResponse: false, indicate: false, broadcast: false, ...props },
    readValue: async () => { calls.push(`read ${uuid(id)}`); return text(value); },
    ...(isHeart(id) ? {
      addEventListener: (_, listener) => heart.add(listener), removeEventListener: (_, listener) => heart.delete(listener),
      startNotifications: async () => { calls.push('measure'); }, stopNotifications: async () => { calls.push('rest'); },
    } : {}),
  }, { get: (at, key) => { if (/^write/.test(String(key)) || (/^start/.test(String(key)) && !isHeart(id))) calls.push(`FORBIDDEN ${String(key)}`); return key === 'value' ? at.value : at[key]; } });
  const known = services.map(([id, list]) => ({ uuid: uuid(id), list: list.map((c) => characteristic(...c)) }));
  const service = (s) => ({
    uuid: s.uuid,
    getCharacteristics: async () => s.list,
    getCharacteristic: async (id) => s.list.find((c) => c.uuid === uuid(id)) ?? Promise.reject(denied('NotFoundError', 'no')),
  });
  const gatt = {
    connected: false,
    connect: async () => { calls.push('connect'); gatt.connected = true; return gatt; },
    disconnect: () => { calls.push('disconnect'); if (gatt.connected) { gatt.connected = false; listeners.gattserverdisconnected?.(); } },
    getPrimaryServices: async () => {
      const seen = known.filter((s) => asked.includes(s.uuid));
      return seen.length ? seen.map(service) : Promise.reject(denied('NotFoundError', 'no'));
    },
    getPrimaryService: async (id) => service(known.find((s) => s.uuid === uuid(id))),
  };
  const beat = (...bytes) => {
    const channel = known.flatMap((s) => s.list).find((c) => c.uuid === uuid(0x2a37));
    channel.value = new DataView(Uint8Array.from(bytes).buffer);
    heart.forEach((listener) => listener());
  };
  // เบราว์เซอร์จริงให้รหัสใหม่หลังเปิดแอปใหม่
  const device = { id: `test-device-${Math.random()}`, name: 'TEST-BAND', gatt, addEventListener: (name, listener) => { listeners[name] = listener; } };
  window.fake = { calls, options: null, beat, drop: () => { gatt.connected = false; listeners.gattserverdisconnected?.(); } };
  Object.defineProperty(Navigator.prototype, 'bluetooth', {
    configurable: true,
    get: () => ({
      getAvailability: async () => available,
      addEventListener() {},
      requestDevice: async (options) => {
        window.fake.options = options;
        asked = (options.optionalServices ?? []).map(uuid);
        return pick === 'device' ? device : Promise.reject(denied(pick, 'x'));
      },
    }),
  });
};
const VEEPOO = [
  ['f0080001-0451-4000-b000-000000000000', [['f0080002-0451-4000-b000-000000000000', { notify: true }, ''], ['f0080003-0451-4000-b000-000000000000', { writeWithoutResponse: true }, '']]],
  [0x180f, [[0x2a19, { read: true, notify: true }, 'X']]],
  [0x180a, [[0x2a24, { read: true }, 'TEST-MODEL'], [0x2a25, { read: true }, 'SERIAL-SECRET']]],
];
const WITH_HEART = [...VEEPOO, [0x180d, [[0x2a37, { notify: true }, '']]]];
const beat = (app, ...bytes) => app.page.evaluate((b) => window.fake.beat(...b), bytes);
const calls = (app) => app.page.evaluate(() => window.fake.calls);
const start = async (app, setup) => {
  await app.page.addInitScript(fake, setup);
  await app.open();
  await app.welcome();
  await app.open('/device/setup');
};

await run('บลูทูธ', 8105, [
  ['เลือกเครื่องแล้วอ่านรายการช่องได้ ไม่เขียนอะไร และไม่อ่านหมายเลขเครื่อง', {}, async (app) => {
    await start(app, { services: VEEPOO });
    await app.press('ค้นหาสายรัด');
    await app.see('เชื่อมต่อแล้ว');
    const { options, calls } = await app.page.evaluate(() => ({ options: window.fake.options, calls: window.fake.calls }));
    assert.equal(options.acceptAllDevices, true, 'ต้องไม่ซ่อนเครื่องที่ไม่ประกาศรหัส 0xF8F8');
    assert.equal(options.filters, undefined);
    assert.ok(options.optionalServices.length >= 6);
    assert.equal(calls.filter((c) => c.startsWith('FORBIDDEN')).length, 0);
    assert.equal(calls.some((c) => c.includes('2a25')), false, 'หมายเลขเครื่องเป็นข้อมูลระบุตัว ต้องไม่อ่าน');
    await app.open('/device/diagnostics');
    await app.press('GATT');
    await app.see('TEST-MODEL');
    await app.see('เบราว์เซอร์ให้เห็นเฉพาะช่องที่แอปขอไว้ล่วงหน้า');
    assert.doesNotMatch(await app.text(), /SERIAL-SECRET/);
    app.noTroubles();
  }],
  ['ปิดหน้าต่างเลือกเครื่อง: บอกวิธีหา ไม่ขึ้นว่าเชื่อมต่อ', {}, async (app) => {
    await start(app, { services: VEEPOO, pick: 'NotFoundError' });
    await app.press('ค้นหาสายรัด');
    await app.see('ยังไม่ได้เลือกสายรัด');
    assert.doesNotMatch(await app.text(), /เชื่อมต่อแล้ว/);
    await app.see('ชื่อเดียวกับใน G Band');
    await app.page.evaluate(() => { window.fake.options = null; });
    await app.press('ค้นหาอีกครั้ง');
    await app.page.waitForFunction(() => window.fake.options?.acceptAllDevices === true);
  }],
  ['ไม่ได้รับอนุญาต และบลูทูธปิด: บอกเหตุตรงกับที่เกิด', {}, async (app) => {
    await start(app, { services: VEEPOO, pick: 'SecurityError' });
    await app.press('ค้นหาสายรัด');
    await app.see('อนุญาตบลูทูธให้เว็บไซต์นี้');
    assert.equal(await app.has('เปิดการตั้งค่า'), false, 'เว็บเปิดการตั้งค่าของเครื่องไม่ได้ จึงต้องไม่มีปุ่มนี้');
  }],
  ['เครื่องที่ไม่ใช่ตระกูลเดียวกัน: บอกว่าไม่พบหลักฐาน และไม่จำเครื่อง', {}, async (app) => {
    await start(app, { services: [[0x180d, [[0x2a37, { notify: true }, '']]]] });
    await app.press('ค้นหาสายรัด');
    await app.see('ไม่พบหลักฐานว่าเป็นตระกูลเดียวกับ LOOP');
    await app.open('/device');
    assert.doesNotMatch(await app.text(), /เชื่อมต่อแล้ว|TEST-BAND/);
  }],
  ['ชีพจรสด: ตัวเลขขึ้นเมื่อสายรัดส่งมาจริง บันทึกลงประวัติ และหยุดได้', {}, async (app) => {
    await start(app, { services: WITH_HEART });
    await app.press('ค้นหาสายรัด');
    await app.press('วัดชีพจรสด');
    await app.see('รอค่าจากสายรัด');
    assert.deepEqual((await calls(app)).filter((c) => c === 'measure'), ['measure']);
    await beat(app, 0x06, 72);
    await app.see('ค่าที่สายรัดเพิ่งส่งมา');
    assert.match(await app.text(), /72\s*ครั้ง\/นาที/);
    await app.see('ได้แล้ว 1 ค่า');
    await beat(app, 0x04, 72);
    await app.see('สายรัดยังไม่แนบผิว');
    assert.doesNotMatch(await app.text(), /72\s*ครั้ง\/นาที/);
    await app.press('หยุดวัด');
    await app.press('เริ่มวัด');
    assert.deepEqual((await calls(app)).filter((c) => /measure|rest|FORBIDDEN/.test(c)), ['measure', 'rest', 'measure']);
    await app.open('/heart-rate');
    await app.see('72');
    app.noTroubles();
  }],
  ['ไม่มีช่องชีพจรมาตรฐาน: บอกว่าอ่านไม่ได้ ไม่มีปุ่มวัด', {}, async (app) => {
    await start(app, { services: VEEPOO });
    await app.press('ค้นหาสายรัด');
    await app.see('เชื่อมต่อแล้ว');
    await app.press('เสร็จแล้ว');
    await app.press('เชื่อมต่อแล้ว');
    await app.see('ไม่พบช่องชีพจรมาตรฐานในสายรัด');
    assert.equal(await app.has('เริ่มวัด'), false);
  }],
  ['เปิดแอปใหม่แล้วต่อเครื่องเดิม: แตะครั้งเดียวเปิดหน้าต่างเลือก และไม่ได้เครื่องซ้ำ', {}, async (app) => {
    await start(app, { services: WITH_HEART });
    await app.press('ค้นหาสายรัด');
    await app.see('เชื่อมต่อแล้ว');
    await app.open('/device');
    await app.press('เชื่อมต่อใหม่');
    await app.see('เชื่อมต่อแล้ว');
    const { filters } = await app.page.evaluate(() => window.fake.options);
    assert.deepEqual(filters, [{ name: 'TEST-BAND' }]);
    assert.equal((await app.text()).split('TEST-BAND').length - 1, 1);
    app.noTroubles();
  }],
  ['สายรัดหลุด: เลิกขึ้นว่าเชื่อมต่อแล้วทันที', {}, async (app) => {
    await start(app, { services: VEEPOO });
    await app.press('ค้นหาสายรัด');
    await app.see('เชื่อมต่อแล้ว');
    await app.page.evaluate(() => window.fake.drop());
    await app.page.waitForFunction(() => !document.body.innerText.replace(/\u2060/g, '').includes('เชื่อมต่อแล้ว'));
  }],
]);
