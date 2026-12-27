// รหัสของแอป: ไม่มีรหัสเปิดฐานข้อมูลไม่ได้จริง ไม่ใช่แค่บังหน้าจอ
import assert from 'node:assert/strict';
import { App, run } from './_app.mjs';

const CODE = 'รหัสลับ๒๕๖๙';
const lockOn = async (app) => {
  await app.open('/privacy');
  await app.press('ล็อกด้วยรหัสของแอป');
  await app.fill('รหัสของแอป', '123');
  await app.press('เปิดการล็อก');
  await app.see('รหัสต้องยาวอย่างน้อย 6 ตัว');
  await app.fill('รหัสของแอป', CODE);
  await app.fill('ใส่รหัสอีกครั้ง', 'ไม่ตรงกัน');
  await app.press('เปิดการล็อก');
  await app.see('รหัสสองช่องไม่ตรงกัน');
  await app.fill('ใส่รหัสอีกครั้ง', CODE);
  await app.press('เปิดการล็อก');
  await app.page.waitForFunction(() => document.querySelector('[role=switch]')?.getAttribute('aria-checked') === 'true');
};
/** ทำให้หน้าต่างเหมือนถูกสลับออกไปแล้วกลับมา */
const away = (page, ms) => page.evaluate((passed) => {
  const real = Date.now;
  const show = (state) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => state === 'hidden' });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  };
  show('hidden');
  const during = document.body.innerText;
  Date.now = () => real() + passed;
  show('visible');
  return during;
}, ms);

await run('รหัสล็อก', 8102, [
  ['ตั้งรหัส เปิดใหม่ต้องใส่ รหัสผิดไม่เปิด รหัสถูกเห็นข้อมูล', {}, async (app, { context }) => {
    await app.open();
    await app.welcome();
    await app.weigh(72.4);
    await lockOn(app);
    await app.page.close();
    const again = new App(await context.newPage(), app.origin);
    await again.open();
    await again.see('ใส่รหัสเพื่อเปิดแอป');
    assert.doesNotMatch(await again.text(), /72\.4/);
    // กุญแจที่ไม่มีรหัสต้องไม่เหลืออยู่
    const names = await again.page.evaluate(() => new Promise((resolve) => {
      indexedDB.open('loop-health').onsuccess = ({ target: { result } }) => {
        result.transaction('secrets').objectStore('secrets').getAllKeys().onsuccess = (e) => resolve(e.target.result);
      };
    }));
    assert.deepEqual(names.sort(), ['device-key', 'loop-health.locked-database-key']);
    await again.fill('รหัสของแอป', 'ผิดแน่นอน');
    await again.press('ปลดล็อก');
    await again.see('รหัสไม่ถูกต้อง');
    await again.fill('รหัสของแอป', CODE);
    await again.press('ปลดล็อก');
    await again.see('72.4');
    again.noTroubles();
  }],
  ['ออกไปนานเกินหนึ่งนาทีต้องใส่รหัส ออกไปสั้นกว่านั้นไม่ต้อง และค่าถูกบังระหว่างสลับ', {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.weigh(73.5);
    await lockOn(app);
    await app.press('กลับ');
    await app.press('หน้าหลัก');
    await app.see('73.5');
    await away(app.page, 20_000);
    await app.page.waitForTimeout(300);
    assert.doesNotMatch(await app.text(), /ใส่รหัสเพื่อเปิดแอป/);
    await away(app.page, 120_000);
    await app.see('ใส่รหัสเพื่อเปิดแอป');
    // เนื้อหาข้างหลังกดไม่ได้และไม่ถูกอ่านให้ฟัง
    assert.equal(await app.has('หน้าหลัก'), false);
    const spoken = await app.spoken();
    assert.match(spoken, /ใส่รหัสเพื่อเปิดแอป/);
    assert.doesNotMatch(spoken, /73\.5|หน้าหลัก/);
    await app.fill('รหัสของแอป', CODE);
    await app.press('ปลดล็อก');
    await app.press('หน้าหลัก');
    await app.see('73.5');
  }],
  ['ปิดการล็อกต้องใส่รหัสเดิม แล้วเปิดใหม่ไม่ถามอีก', {}, async (app) => {
    await app.open();
    await app.welcome();
    await lockOn(app);
    await app.press('ล็อกด้วยรหัสของแอป');
    await app.fill('รหัสของแอป', 'ผิด');
    await app.press('ปิดการล็อก');
    await app.see('รหัสไม่ถูกต้อง');
    await app.fill('รหัสของแอป', CODE);
    await app.press('ปิดการล็อก');
    await app.page.waitForFunction(() => document.querySelector('[role=switch]')?.getAttribute('aria-checked') === 'false');
    await app.reload();
    await app.see('ความยินยอม');
  }],
  ['ลืมรหัส: บอกผลก่อน แล้วเริ่มใหม่ได้', {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.weigh(74.6);
    await lockOn(app);
    await app.reload();
    await app.press('ลืมรหัส');
    await app.see('ข้อมูลเดิมเปิดไม่ได้หากไม่มีรหัส');
    await app.press('กลับไปใส่รหัส');
    await app.press('ลืมรหัส');
    await app.press('ลบและเริ่มใหม่');
    await app.see('เข้าใจได้ในที่เดียว');
    await app.open();
    await app.welcome();
    assert.doesNotMatch(await app.text(), /74\.6/);
  }],
]);
