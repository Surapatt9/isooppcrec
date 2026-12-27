// ที่เก็บข้อมูล: อยู่ครบหลังเปิดใหม่ เข้ารหัสบนดิสก์จริง ปิดกลางคันไม่เสีย และเปิดได้ทีละหน้าต่าง
import assert from 'node:assert/strict';
import { App, run } from './_app.mjs';

/** น้ำหนักที่ใช้เป็นร่องรอย ถ้าไฟล์ไม่ได้เข้ารหัสจะค้นเจอ */
const NOTE = 'SECRET-NAME-7391';

/** ทุกไบต์ของแอปบนดิสก์ส่วนตัวของเว็บ อ่านได้เมื่อหน้าต่างของแอปปิดแล้วเท่านั้น */
const onDisk = (page) => page.evaluate(async (secret) => {
  const found = { files: 0, bytes: 0, plain: 0, leaks: 0, schema: 0 };
  const walk = async (dir) => {
    for await (const entry of dir.values()) {
      if (entry.kind === 'directory') { await walk(entry); continue; }
      const text = new TextDecoder('latin1').decode(await (await entry.getFile()).arrayBuffer());
      found.files += 1;
      found.bytes += text.length;
      if (text.includes('SQLite format 3')) found.plain += 1;
      if (text.includes(secret)) found.leaks += 1;
      if (text.includes('CREATE TABLE') || text.includes('body_metrics')) found.schema += 1;
    }
  };
  await walk(await navigator.storage.getDirectory());
  return found;
}, NOTE);

await run('ที่เก็บข้อมูล', 8101, [
  ['ค่าที่กรอกอยู่ครบหลังโหลดใหม่และปิดเปิดหน้าต่าง', {}, async (app, { context }) => {
    await app.open();
    await app.welcome();
    await app.weigh(71.3);
    await app.reload();
    await app.see('71.3');
    await app.page.close();
    const again = new App(await context.newPage(), app.origin);
    await again.open();
    await again.see('71.3');
    app.noTroubles();
    again.noTroubles();
  }],
  ['ไฟล์บนดิสก์เข้ารหัสทั้งหมด ไม่มีชื่อผู้ใช้หรือชื่อตารางให้อ่าน', {}, async (app, { context }) => {
    await app.open();
    await app.welcome();
    await app.press('โปรไฟล์');
    await app.press('ข้อมูลส่วนตัว');
    await app.fill('ชื่อที่แสดง', NOTE);
    await app.press('บันทึก');
    await app.see(NOTE);
    await app.page.close();
    const blank = await context.newPage();
    await blank.goto(`${app.origin}/manifest.webmanifest`);
    const disk = await onDisk(blank);
    assert.ok(disk.bytes > 100_000, `อ่านไฟล์ไม่ได้จริง ${JSON.stringify(disk)}`);
    assert.deepEqual({ plain: disk.plain, leaks: disk.leaks, schema: disk.schema }, { plain: 0, leaks: 0, schema: 0 });
    // กุญแจในเบราว์เซอร์ไม่ได้เก็บเป็นตัวหนังสือ และเอากุญแจชั้นนอกออกไปไม่ได้
    const secrets = await blank.evaluate(() => new Promise((resolve, reject) => {
      const request = indexedDB.open('loop-health');
      request.onsuccess = () => {
        const all = request.result.transaction('secrets').objectStore('secrets');
        const out = [];
        all.openCursor().onsuccess = ({ target: { result: at } }) => {
          if (!at) return resolve(out);
          out.push({ name: at.key, extractable: at.value instanceof CryptoKey ? at.value.extractable : null, text: typeof at.value === 'string' });
          at.continue();
        };
      };
      request.onerror = () => reject(request.error);
    }));
    assert.deepEqual(secrets.map((s) => s.name).sort(), ['device-key', 'loop-health.database-key']);
    assert.ok(secrets.every((s) => !s.text));
    assert.equal(secrets.find((s) => s.name === 'device-key').extractable, false);
    const stored = await blank.evaluate(() => [localStorage.length, sessionStorage.length]);
    assert.equal(stored[0], 0, 'ต้องไม่มีอะไรใน localStorage');
  }],
  ['ปิดกลางการบันทึกหลายครั้ง ฐานข้อมูลยังเปิดได้และค่าที่บันทึกเสร็จแล้วอยู่ครบ', {}, async (app, { context }) => {
    await app.open();
    await app.welcome();
    await app.weigh(70.1);
    let current = app;
    for (const wait of [0, 15, 40]) {
      await current.press('บันทึกค่าเอง');
      await current.press('น้ำหนักและไขมัน');
      await current.fill('น้ำหนัก', '88.8');
      await current.mark('บันทึก');
      await current.page.evaluate((ms) => {
        document.querySelector('[data-hit]').click();
        return new Promise((r) => setTimeout(r, ms));
      }, wait);
      await current.page.close();
      current = new App(await context.newPage(), app.origin);
      await current.open();
      await current.press('สุขภาพ');
      await current.see('น้ำหนัก');
      assert.doesNotMatch(await current.text(), /เปิดข้อมูลไม่สำเร็จ|ข้อมูลเดิมเปิดไม่ได้/);
      await current.home();
    }
    await current.press('ประวัติ');
    await current.see('70.1');
  }],
  ['สองหน้าต่าง: หน้าต่างที่สองบอกเหตุ แล้วรับช่วงต่อได้ หน้าต่างเดิมหยุดแสดงค่า', {}, async (app, { context }) => {
    await app.open();
    await app.welcome();
    await app.weigh(69.9);
    const second = new App(await context.newPage(), app.origin);
    await second.open();
    await second.see('แอปเปิดอยู่ในหน้าต่างอื่น');
    assert.doesNotMatch(await second.text(), /69\.9/);
    await second.press('ใช้หน้าต่างนี้');
    await second.see('69.9');
    await app.see('แอปเปิดอยู่ในหน้าต่างอื่น');
    assert.doesNotMatch(await app.text(), /69\.9/);
    await app.press('ใช้หน้าต่างนี้');
    await app.see('69.9');
    await second.see('แอปเปิดอยู่ในหน้าต่างอื่น');
  }],
  ['กุญแจหาย: ไม่ลบเองและไม่สร้างทับ จนกว่าผู้ใช้จะยืนยัน', {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.page.evaluate(() => new Promise((resolve, reject) => {
      const request = indexedDB.open('loop-health');
      request.onsuccess = () => {
        const tx = request.result.transaction('secrets', 'readwrite');
        tx.objectStore('secrets').clear();
        tx.oncomplete = () => { request.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    }));
    await app.reload();
    await app.see('เริ่มใหม่');
    await app.reload();
    await app.press('เริ่มใหม่');
    await app.press('ลบและเริ่มใหม่');
    await app.see('เข้าใจได้ในที่เดียว');
    await app.welcome();
  }],
  ['ไม่มีที่เก็บข้อมูล: บอกเหตุและวิธีแก้ ไม่เก็บแบบไม่เข้ารหัส', {}, async (app) => {
    await app.page.addInitScript(() => {
      StorageManager.prototype.getDirectory = undefined;
    });
    await app.open();
    await app.see('เบราว์เซอร์นี้เก็บข้อมูลไม่ได้');
    assert.equal(await app.has('เริ่มใช้งาน'), false);
  }],
  ['ลบข้อมูลทั้งหมดแล้วกลับไปเหมือนเพิ่งติดตั้ง', {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.weigh(66.6);
    await app.open('/privacy');
    await app.press('ลบข้อมูลทั้งหมดในเครื่องนี้');
    await app.fill('พิมพ์คำว่า ลบ', 'ลบ');
    await app.press('ลบถาวร');
    await app.see('เข้าใจได้ในที่เดียว');
    await app.welcome();
    assert.doesNotMatch(await app.text(), /66\.6/);
  }],
]);
