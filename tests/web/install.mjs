// ติดตั้ง ออฟไลน์ และอัปเดต รวมถึงการวางไว้ใต้โฟลเดอร์ย่อยแบบ GitHub Pages
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../../scripts/_files.mjs';
import { IPHONE, App, run } from './_app.mjs';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-web-install-'));
fs.cpSync(path.join(ROOT, 'dist'), folder, { recursive: true });
const offlineReady = (page) => page.waitForFunction(() => navigator.serviceWorker.ready.then(() => !!navigator.serviceWorker.controller));

await run('ติดตั้ง', 8104, [
  ['ตัดอินเทอร์เน็ตแล้วเปิดใหม่ ใช้ได้ครบทุกหน้า และบันทึกได้', {}, async (app, { context, server }) => {
    await app.open();
    await app.welcome();
    await offlineReady(app.page);
    await context.setOffline(true);
    server.closeAllConnections();
    await app.page.close();
    const again = new App(await context.newPage(), app.origin);
    const lost = [];
    again.page.on('requestfailed', (r) => lost.push(r.url()));
    await again.open();
    await again.weigh(62.5);
    for (const page of ['/health', '/history', '/profile', '/privacy', '/settings', '/device', '/device/setup', '/device/diagnostics', '/glucose', '/heart-rate']) {
      await again.open(page);
      assert.notEqual((await again.text()).length, 0);
    }
    await again.open();
    await again.see('62.5');
    assert.deepEqual(lost, []);
    again.noTroubles();
    await context.setOffline(false);
  }],
  ['ไม่ติดต่อที่อื่นเลยนอกจากโฮสต์ของแอปเอง', {}, async (app) => {
    const hosts = new Set();
    app.page.on('request', (r) => hosts.add(new URL(r.url()).host));
    await app.open();
    await app.welcome();
    await app.weigh(61.8);
    await app.press('สุขภาพ');
    await app.press('ประวัติ');
    await app.press('โปรไฟล์');
    assert.deepEqual([...hosts].filter(Boolean), ['localhost:8104']);
  }],
  ['Chromium ยอมรับว่าติดตั้งได้ ไอคอนและ manifest ครบ', {}, async (app, { context }) => {
    await app.open();
    const session = await context.newCDPSession(app.page);
    const { errors, data } = await session.send('Page.getAppManifest');
    assert.deepEqual(errors, []);
    const manifest = JSON.parse(data);
    assert.equal(manifest.display, 'standalone');
    for (const icon of manifest.icons) {
      const size = await app.page.evaluate(async (src) => {
        const bitmap = await createImageBitmap(await (await fetch(src)).blob());
        return `${bitmap.width}x${bitmap.height}`;
      }, icon.src);
      assert.equal(size, icon.sizes);
    }
    assert.equal(manifest.name, 'isoop');
    assert.deepEqual(manifest.launch_handler.client_mode, ['focus-existing', 'auto']);
    assert.deepEqual(manifest.shortcuts.map((s) => s.url), ['./?add=glucose', './?add=body', './?add=pressure', './device']);
    const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
    // หน้าต่างแบบไม่ระบุตัวตนของเบราว์เซอร์ทดสอบติดตั้งไม่ได้เสมอ ไม่ใช่ปัญหาของแอป
    assert.deepEqual(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito'), []);
  }],
  ['เบราว์เซอร์มีหน้าต่างติดตั้ง: ปุ่มเปิดหน้าต่างนั้นจริง', {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      event.prompt = async () => { window.prompted = true; return { outcome: 'accepted' }; };
      window.dispatchEvent(event);
    });
    await app.press('โปรไฟล์');
    await app.press('ติดตั้งแอป');
    await app.press('ติดตั้ง');
    await app.see('ติดตั้งแล้ว');
    assert.equal(await app.page.evaluate(() => window.prompted), true);
  }],
  ['ลิงก์จากแอปอื่น: เปิดแบบฟอร์มที่ต้องการครั้งเดียว ไม่รับค่าสุขภาพจากลิงก์', {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.open('/?add=body&value=999');
    await app.see('บันทึกน้ำหนักและไขมัน');
    assert.doesNotMatch(await app.page.evaluate(() => [...document.querySelectorAll('input')].map((e) => e.value).join()), /999/);
    await app.press('ปิด');
    await app.page.waitForFunction(() => !window.location.search.includes('add'));
    await app.reload();
    assert.doesNotMatch(await app.text(), /บันทึกน้ำหนักและไขมัน/);
    await app.open('/?add=toString');
    assert.equal(await app.page.locator('[role=dialog]').count(), 0);
    app.noTroubles();
  }],
  ['กดลิงก์ขณะแอปเปิดอยู่: ไปหน้านั้นในหน้าต่างเดิม ไม่โหลดใหม่ และไม่ตามลิงก์ของเว็บอื่น', {}, async (app) => {
    await app.page.addInitScript(() => { Object.defineProperty(window, 'launchQueue', { value: { setConsumer: (consumer) => { window.launch = consumer; } } }); });
    await app.open();
    await app.welcome();
    await app.page.evaluate(() => { window.sameWindow = true; });
    const follow = (url) => app.page.evaluate((targetURL) => window.launch({ targetURL }), url);
    for (const [path, seen] of [['/?add=glucose', 'บันทึกน้ำตาล'], ['/device', 'แอปที่ใช้คู่กัน'], ['/history', 'ประวัติ']]) {
      await follow(app.origin + path);
      await app.see(seen);
    }
    const before = app.page.url();
    await follow('https://example.com/device');
    await follow(`${app.origin}.example.com/device`);
    assert.equal(app.page.url(), before);
    assert.equal(await app.page.evaluate(() => window.sameWindow), true);
    app.noTroubles();
  }],
  ['ลิงก์ออก: เปิดแท็บใหม่ ไม่บอกปลายทางว่ามาจากหน้าใด และลิงก์แอปคัดลอกได้', {}, async (app, { context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await context.route(/play\.google\.com/, (route) => route.fulfill({ body: 'store' }));
    await app.open();
    await app.welcome();
    await app.open('/device');
    const [store] = await Promise.all([context.waitForEvent('page'), app.press('G Band')]);
    assert.equal(store.url(), 'https://play.google.com/store/apps/details?id=com.vpgband.app');
    await store.waitForLoadState();
    assert.deepEqual(await store.evaluate(() => [document.referrer, window.opener]), ['', null]);
    await store.close();
    await app.open('/profile');
    await app.press('ลิงก์ของแอป');
    await app.press('บันทึกความดัน');
    await app.see('คัดลอกลิงก์แล้ว');
    assert.equal(await app.page.evaluate(() => navigator.clipboard.readText()), `${app.origin}/?add=pressure`);
    app.noTroubles();
  }],
  ['iPhone: ชวนติดตั้งก่อนเริ่มบันทึก บอกวิธีของ Safari และบอกว่าใช้บลูทูธไม่ได้', { userAgent: IPHONE, hasTouch: true, isMobile: true }, async (app) => {
    await app.page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'bluetooth', { get: () => undefined }));
    await app.open();
    await app.press('ติดตั้งแอป');
    await app.see('แตะปุ่มแชร์ของ Safari');
    await app.press('ปิด');
    await app.welcome({ first: 'ใช้ในเบราว์เซอร์ไปก่อน' });
    await app.open('/device/setup');
    await app.see('เบราว์เซอร์นี้ใช้บลูทูธไม่ได้');
    await app.see('Bluefy');
    assert.equal(await app.has('ค้นหาสายรัด'), false);
  }],
  ['เปิดใน LINE: ให้ไปเปิดใน Safari หรือ Chrome', { userAgent: `${IPHONE.replace(' Safari/604.1', '')} Safari Line/15.0.0` }, async (app) => {
    await app.open();
    await app.press('เปิดลิงก์นี้ใน Safari หรือ Chrome');
    await app.see('ตอนนี้เปิดอยู่ในแอปอื่น');
    assert.equal(await app.has('คัดลอกลิงก์'), true);
  }],
  ['มีรุ่นใหม่: แจ้ง ผู้ใช้กดแล้วเปิดใหม่ ข้อมูลอยู่ครบ และไฟล์รุ่นเก่าถูกลบ', {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.weigh(60.9);
    await offlineReady(app.page);
    const worker = path.join(folder, 'sw.js');
    fs.writeFileSync(worker, fs.readFileSync(worker, 'utf8').replace(/VERSION = '\w+'/, "VERSION = 'next'"));
    await app.page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await app.see('มีเวอร์ชันใหม่');
    await Promise.all([app.page.waitForEvent('load'), app.press('อัปเดต')]);
    await app.ready();
    await app.see('60.9');
    assert.deepEqual(await app.page.evaluate(() => caches.keys()), ['loop-health-files-next']);
  }],
], { folder });
fs.rmSync(folder, { recursive: true, force: true });
