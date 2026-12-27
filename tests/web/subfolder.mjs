// วางใต้โฟลเดอร์ย่อยแบบ GitHub Pages: ที่อยู่ทุกหน้าเปิดตรงได้ และไฟล์ทั้งหมดมาจากในโฟลเดอร์นั้น
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../../scripts/_files.mjs';
import { App, run } from './_app.mjs';

const base = '/isoop';
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-web-sub-'));
execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-web.mjs'), folder], { env: { ...process.env, ISOOP_BASE_URL: base }, stdio: ['ignore', 'ignore', 'inherit'] });

await run('โฟลเดอร์ย่อย', 8107, [
  ['ใช้งาน เปิดลิงก์ตรง และใช้ออฟไลน์ได้ โดยไม่ขอไฟล์นอกโฟลเดอร์', {}, async (app, { context, server }) => {
    const outside = [];
    context.on('request', (r) => r.url().startsWith('http') && !new URL(r.url()).pathname.startsWith(`${base}/`) && outside.push(r.url()));
    await app.open('/');
    await app.welcome();
    await app.weigh(57.5);
    await app.open('/settings');
    await app.see('ธีม');
    assert.equal(new URL(app.page.url()).pathname, `${base}/settings`);
    await app.page.waitForFunction(() => !!navigator.serviceWorker.controller);
    assert.equal(await app.page.evaluate(async () => new URL((await navigator.serviceWorker.getRegistration()).scope).pathname), `${base}/`);
    await context.setOffline(true);
    server.closeAllConnections();
    await app.page.close();
    const again = new App(await context.newPage(), app.origin);
    await again.open('/history');
    await again.see('57.5');
    assert.equal(await again.page.evaluate(async () => (await document.fonts.ready).size > 0 && [...document.fonts].some((f) => f.status === 'loaded')), true);
    assert.deepEqual(outside, []);
    again.noTroubles();
  }],
], { folder, base });
fs.rmSync(folder, { recursive: true, force: true });
