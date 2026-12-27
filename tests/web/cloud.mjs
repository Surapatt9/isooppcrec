// บัญชีและการสำรองจากเบราว์เซอร์จริงกับ Supabase ที่รันในเครื่องนักพัฒนา ข้ามถ้าไม่ได้ตั้งค่าไว้ วิธีรันอยู่ใน README
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../../scripts/_files.mjs';
import { App, PHONE, run } from './_app.mjs';

const MAIL = process.env.LOOP_TEST_MAILPIT_URL;
if (!MAIL || !process.env.EXPO_PUBLIC_SUPABASE_URL) {
  console.log('ข้าม    คลาวด์ · ไม่ได้ตั้งค่า LOOP_TEST_MAILPIT_URL และ EXPO_PUBLIC_SUPABASE_URL');
  process.exit(0);
}
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-web-cloud-'));
execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-web.mjs'), folder], { stdio: ['ignore', 'ignore', 'inherit'] });

const PASSWORD = 'correct horse battery 12';
const email = `web-${Date.now()}@example.com`;
async function linkFromMail() {
  for (let i = 0; i < 50; i++) {
    const { messages } = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    if (messages?.[0]) {
      const { HTML } = await (await fetch(`${MAIL}/api/v1/message/${messages[0].ID}`)).json();
      await fetch(`${MAIL}/api/v1/messages`, { method: 'DELETE', body: JSON.stringify({ IDs: [messages[0].ID] }) });
      return /href="([^"]+)"/.exec(HTML)[1].replace(/&amp;/g, '&');
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('ไม่มีอีเมลมาถึง');
}
const signIn = async (app, password) => {
  await app.open('/login');
  await app.fill('อีเมล', email);
  await app.fill('รหัสผ่าน', password);
  await app.press('เข้าสู่ระบบ');
};
const allowBackup = async (app) => {
  await app.open('/privacy');
  await app.press('เปิดสำรองบนคลาวด์');
  // ทีละข้อ ปุ่มของข้อที่สองจึงขึ้นหลังตอบข้อแรก
  await app.see('ให้สำรองข้อมูลขึ้นคลาวด์ไหม');
  await app.press('ยินยอม');
  await app.see('ให้ส่งข้อมูลไปต่างประเทศไหม');
  await app.press('ยินยอม');
  await app.press('เสร็จแล้ว');
};

await run('คลาวด์', 8080, [
  ['สมัคร ยืนยันจากลิงก์ในอีเมล สำรอง แล้วเห็นข้อมูลในอีกเครื่อง', {}, async (app, { browser }) => {
    await app.open();
    await app.welcome();
    await app.weigh(58.7);
    await app.open('/login');
    await app.press('ผู้ใช้ใหม่');
    await app.fill('อีเมล', email);
    await app.fill('รหัสผ่าน', PASSWORD);
    await app.press('สมัครบัญชี');
    await app.see('ส่งลิงก์ยืนยันแล้ว');
    await app.page.goto(await linkFromMail());
    await app.ready();
    await app.see('เข้าสู่ระบบแล้ว');
    await app.page.waitForURL(`${app.origin}/login`);
    await app.reload();
    assert.doesNotMatch(await app.text(), /ลิงก์นี้หมดอายุ/, 'โหลดใหม่ต้องไม่ใช้รหัสเดิมซ้ำ');
    // ยังไม่ยินยอม ต้องยังไม่มีอะไรขึ้นคลาวด์
    const sent = [];
    app.page.on('request', (r) => r.url().includes('/rest/v1/') && sent.push(r.url()));
    await app.open();
    await app.weigh(58.9);
    assert.deepEqual(sent, []);
    await allowBackup(app);
    await app.see('สำรองล่าสุด');

    const context = await browser.newContext(PHONE);
    context.setDefaultTimeout(8000);
    try {
      const other = new App(await context.newPage(), app.origin);
      await other.open();
      await other.welcome();
      await signIn(other, PASSWORD);
      await other.see('เข้าสู่ระบบแล้ว');
      await allowBackup(other);
      await other.see('สำรองล่าสุด');
      await other.open();
      await other.see('58.9');
      other.noTroubles();
    } finally {
      await context.close();
    }
    app.noTroubles();
  }],
  ['ลืมรหัสผ่าน: ตั้งรหัสใหม่จากลิงก์ แล้วเข้าด้วยรหัสใหม่ได้', {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.open('/login');
    await app.fill('อีเมล', email);
    await app.press('ลืมรหัสผ่าน');
    await app.see('ตรวจอีเมลของคุณ');
    await app.page.goto(await linkFromMail());
    await app.ready();
    await app.see('ตั้งรหัสผ่านใหม่');
    await app.fill('รหัสผ่าน', `${PASSWORD} ใหม่`);
    await app.press('บันทึก');
    await app.see('เข้าสู่ระบบแล้ว');
    await app.page.waitForURL(`${app.origin}/login`);
  }],
  ['ลบบัญชีและข้อมูลทั้งหมด แล้วเข้าสู่ระบบด้วยบัญชีเดิมไม่ได้', {}, async (app) => {
    await app.open();
    await app.welcome();
    await signIn(app, `${PASSWORD} ใหม่`);
    await app.see('เข้าสู่ระบบแล้ว');
    await app.open('/privacy?open=eraseAll');
    await app.fill('พิมพ์คำว่า ลบ', 'ลบ');
    await app.press('ลบถาวร');
    await app.see('เข้าใจได้ในที่เดียว');
    await app.welcome();
    await signIn(app, `${PASSWORD} ใหม่`);
    await app.see('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
  }],
], { folder });
fs.rmSync(folder, { recursive: true, force: true });
