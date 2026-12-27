// ไฟล์ส่งออก: CSV, PDF, ไฟล์สำรองที่ย้ายข้ามกับแอปในมือถือได้ และการกู้คืน
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { plain, run } from './_app.mjs';

const Database = createRequire(import.meta.url)('better-sqlite3-multiple-ciphers');
const PASS = 'รหัสสำรองยาวพอ๑๒๓';
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-web-files-'));
const save = async (download, name) => {
  const to = path.join(folder, name);
  await download.saveAs(to);
  return to;
};
/** เปิดแบบเดียวกับ SQLCipher ในมือถือ */
const openBackup = (file, pass) => {
  const db = new Database(file);
  db.pragma("cipher='sqlcipher'");
  db.pragma('legacy=4');
  db.pragma(`key='${pass}'`);
  return db;
};
const makeBackup = async (app) => {
  await app.open('/privacy');
  await app.press('ส่งออกทั้งหมด');
  await app.press('ไฟล์สำรอง');
  await app.fill('รหัสไฟล์สำรอง', PASS);
  await app.fill('ใส่รหัสอีกครั้ง', PASS);
  const waiting = app.page.waitForEvent('download');
  await app.press('สร้างไฟล์สำรอง');
  return waiting;
};
const restore = async (app, file, pass) => {
  const chooser = app.page.waitForEvent('filechooser');
  await app.press('เลือกไฟล์');
  await (await chooser).setFiles(file);
  await app.fill('รหัสไฟล์สำรอง', pass);
  await app.press('เปิดดูไฟล์');
};

await run('ไฟล์', 8103, [
  ['CSV ดาวน์โหลดได้ มีค่าและที่มา', {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.weigh(68.2);
    await app.open('/privacy');
    await app.press('ส่งออกทั้งหมด');
    const waiting = app.page.waitForEvent('download');
    await app.press('CSV');
    const download = await waiting;
    assert.match(download.suggestedFilename(), /^isoop-.+\.csv$/);
    const text = fs.readFileSync(await save(download, 'all.csv'), 'utf8');
    assert.match(text, /68\.2/);
    assert.equal(text.charCodeAt(0), 0xfeff, 'Excel ต้องรู้ว่าเป็น UTF-8');
    app.noTroubles();
  }],
  ['ไม่มีข้อมูล: บอกตรง ๆ ไม่สร้างไฟล์เปล่า', {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.open('/privacy');
    await app.press('ส่งออกทั้งหมด');
    await app.press('CSV');
    await app.see('ยังไม่มีข้อมูลให้ส่งออก');
  }],
  ['PDF เปิดหน้าพิมพ์ มีเฉพาะรายงาน แล้วคืนหน้าแอปให้ครบ', {}, async (app) => {
    await app.page.addInitScript(() => {
      window.print = () => { window.printed = { title: document.title }; };
    });
    await app.open();
    await app.welcome();
    await app.weigh(67.7);
    await app.open('/privacy');
    await app.press('ส่งออกทั้งหมด');
    await app.press('PDF');
    await app.page.waitForFunction(() => window.printed);
    assert.match(await app.page.evaluate(() => window.printed.title), /^isoop-.+\d$/);
    await app.page.emulateMedia({ media: 'print' });
    const seen = await app.page.evaluate(() => ({
      app: getComputedStyle(document.getElementById('root')).display,
      report: document.getElementById('print').shadowRoot.textContent,
      font: getComputedStyle(document.getElementById('print')).fontSize,
    }));
    assert.equal(seen.app, 'none');
    assert.match(plain(seen.report), /67\.7/);
    assert.equal(seen.font, '12px');
    const pdf = path.join(folder, 'report.pdf');
    fs.writeFileSync(pdf, await app.page.pdf({ preferCSSPageSize: true }));
    assert.ok(fs.statSync(pdf).size > 8000);
    if (process.env.KEEP) fs.copyFileSync(pdf, path.join(process.env.KEEP, 'report.pdf'));
    await app.page.emulateMedia({ media: null });
    await app.page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    assert.deepEqual(await app.page.evaluate(() => [!!document.getElementById('print'), document.title]), [false, 'isoop']);
  }],
  ['ไฟล์สำรองเข้ารหัสจริง เปิดด้วย SQLCipher ของฝั่งมือถือได้ และรหัสผิดเปิดไม่ได้', {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.weigh(65.4);
    const file = await save(await makeBackup(app), 'web.isoop');
    const bytes = fs.readFileSync(file);
    assert.notEqual(bytes.subarray(0, 15).toString('latin1'), 'SQLite format 3');
    assert.equal(bytes.includes('body_metrics'), false);
    const db = openBackup(file, PASS);
    assert.equal(db.prepare('SELECT count(*) AS n FROM body_metrics').get().n, 1);
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name IN ('local_state', 'raw_device_samples')").get().n, 0);
    db.close();
    assert.throws(() => openBackup(file, 'ผิด').prepare('SELECT * FROM sqlite_master').all());
  }],
  ['กู้คืน: รหัสผิดไม่แตะข้อมูลเดิม ดูก่อนได้ แล้วแทนที่ทั้งหมด', {}, async (app, { browser }) => {
    await app.open();
    await app.welcome();
    await app.weigh(64.1);
    const file = await save(await makeBackup(app), 'move.isoop');
    // เครื่องใหม่ที่ยังไม่เคยเปิดแอป
    const context = await browser.newContext({ locale: 'th-TH' });
    context.setDefaultTimeout(8000);
    try {
      const { App } = await import('./_app.mjs');
      const other = new App(await context.newPage(), app.origin);
      await other.open();
      await other.press('กู้คืนจากไฟล์สำรอง');
      await restore(other, file, 'รหัสผิดนะครับ');
      await other.see('รหัสไม่ถูกต้อง หรือไฟล์เสียหาย');
      await other.fill('รหัสไฟล์สำรอง', PASS);
      await other.press('เปิดดูไฟล์');
      await other.see('1 รายการ');
      await other.press('แทนที่ข้อมูลในเครื่องนี้ทั้งหมด');
      await other.see('กู้คืนแล้ว 1 รายการ');
      // ความยินยอมมากับไฟล์ จึงไม่ถามซ้ำ
      await other.welcome({ consented: true });
      await other.see('64.1');
      await other.reload();
      await other.see('64.1');
      other.noTroubles();
    } finally {
      await context.close();
    }
  }],
  ['ไฟล์ที่ไม่ใช่ไฟล์สำรองถูกปฏิเสธ', {}, async (app) => {
    const wrong = path.join(folder, 'photo.isoop');
    fs.writeFileSync(wrong, Buffer.alloc(9000, 7));
    await app.open();
    await app.press('กู้คืนจากไฟล์สำรอง');
    await restore(app, wrong, PASS);
    await app.see('รหัสไม่ถูกต้อง หรือไฟล์เสียหาย');
    await app.press('ปิด');
    await app.welcome();
  }],
  ['มือถือ: ใช้หน้าแชร์ และถ้าเบราว์เซอร์ขอให้กดอีกครั้ง แอปมีปุ่มให้', { hasTouch: true, isMobile: true }, async (app) => {
    await app.page.addInitScript(() => {
      window.shared = [];
      window.refuse = 1;
      navigator.canShare = () => true;
      navigator.share = async ({ files }) => {
        if (window.refuse-- > 0) throw new DOMException('tap again', 'NotAllowedError');
        window.shared.push(files[0].name);
      };
    });
    await app.open();
    await app.welcome({ first: (await app.has('ใช้ในเบราว์เซอร์ไปก่อน')) ? 'ใช้ในเบราว์เซอร์ไปก่อน' : 'เริ่มใช้งาน' });
    await app.weigh(63.3);
    await app.open('/privacy');
    await app.press('ส่งออกทั้งหมด');
    await app.press('CSV');
    await app.see('ไฟล์พร้อมแล้ว');
    assert.equal(await app.page.evaluate(() => window.shared.length), 0);
    await app.press('บันทึกหรือแชร์');
    await app.page.waitForFunction(() => window.shared.length === 1);
    assert.match(await app.page.evaluate(() => window.shared[0]), /\.csv$/);
  }],
]);
fs.rmSync(folder, { recursive: true, force: true });
