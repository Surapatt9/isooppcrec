// ตัวช่วยของการทดสอบชุดเว็บ: เปิดโฮสต์จำลอง เปิดเบราว์เซอร์จริง และกดปุ่มด้วยข้อความที่ผู้ใช้เห็น
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../../scripts/serve-web.mjs';

let playwright;
try {
  playwright = createRequire(import.meta.url)('playwright');
} catch {
  console.error('ต้องมี Playwright ก่อน: npm install --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

export const PHONE = { viewport: { width: 390, height: 844 }, locale: 'th-TH', timezoneId: 'Asia/Bangkok' };
export const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
export const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36';

/** ข้อความไทยมีตัวเชื่อมคำที่มองไม่เห็น (U+2060) และช่องว่างห้ามตัด ทำให้เป็นข้อความธรรมดาก่อนเทียบ */
export const plain = (text) => (text ?? '').replace(/\u2060/g, '').replace(/\u00A0/g, ' ').trim();

export class App {
  constructor(page, origin) {
    this.page = page;
    this.origin = origin;
    this.troubles = [];
    page.on('console', (m) => m.type() === 'error' && this.troubles.push(m.text()));
    page.on('pageerror', (e) => this.troubles.push(String(e.stack ?? e)));
  }
  async open(path = '/') {
    await this.page.goto(this.origin + path);
    await this.ready();
  }
  ready() {
    return this.page.waitForFunction(() => !document.getElementById('cover') && document.getElementById('root')?.innerText.trim());
  }
  async reload() {
    await this.page.reload();
    await this.ready();
  }
  /** หาปุ่มที่กดได้จริงตามข้อความหรือชื่อ ตรงทั้งหมดก่อน แล้วจึงขึ้นต้นด้วย */
  async mark(text) {
    return this.page.evaluate((want) => {
      const clean = (s) => (s ?? '').replace(/\u2060/g, '').trim();
      const all = [...document.querySelectorAll('[role=button],[role=tab],[role=switch],[role=radio],[role=checkbox],[role=link],a,button')].filter((e) => {
        const box = e.getBoundingClientRect();
        return e.checkVisibility() && !e.closest('[inert],[aria-hidden=true]') && box.width && box.height;
      });
      const names = (e) => [clean(e.getAttribute('aria-label')), clean(e.innerText), clean(e.innerText.split('\n')[0])];
      const hit = all.findLast((e) => names(e).includes(want)) ?? all.findLast((e) => names(e).some((n) => n.startsWith(want)));
      document.querySelectorAll('[data-hit]').forEach((e) => e.removeAttribute('data-hit'));
      hit?.setAttribute('data-hit', '');
      return !!hit;
    }, text);
  }
  async has(text) {
    return this.mark(text);
  }
  async press(text) {
    let why = 'ไม่พบปุ่ม';
    for (let i = 0; i < 30; i++) {
      if (await this.mark(text)) {
        try {
          return await this.page.locator('[data-hit]').click({ timeout: 1500 });
        } catch (error) {
          // หน้าเพิ่งเปลี่ยน ปุ่มที่หาเจออาจเป็นของหน้าก่อน
          why = String(error).split('\n').slice(0, 8).join(' ');
        }
      } else {
        await this.page.waitForTimeout(100);
      }
    }
    throw new Error(`กด "${text}" ไม่ได้ที่ ${this.page.url()}: ${why}\n${await this.text()}`);
  }
  async fill(label, value) {
    const inputs = this.page.locator('input:visible, textarea:visible');
    for (let i = 0; ; i++) {
      const names = await inputs.evaluateAll((all) => all.map((e) => (e.closest('[inert]') ? '' : e.getAttribute('aria-label') ?? '')));
      const at = names.findLastIndex((n) => plain(n).startsWith(label));
      if (at !== -1) return inputs.nth(at).fill(value);
      if (i === 40) throw new Error(`ไม่พบช่อง "${label}" มีแต่ ${names.map(plain).join(', ')}\n${await this.text()}`);
      await this.page.waitForTimeout(100);
    }
  }
  async text() {
    return plain(await this.page.locator('body').innerText());
  }
  async see(text) {
    for (let i = 0; !(await this.text()).includes(text); i++) {
      if (i === 50) throw new Error(`ไม่เห็น "${text}" ที่ ${this.page.url()}\n${await this.text()}`);
      await this.page.waitForTimeout(100);
    }
  }
  /** ผ่านหน้าเริ่มใช้งานจนถึงหน้าหลัก */
  async welcome({ first = 'เริ่มใช้งาน', consented = false } = {}) {
    await this.press(first);
    for (const step of ['ต่อไป', consented ? 'ต่อไป' : 'อนุญาต', 'ข้าม', 'ไปหน้าหลัก']) await this.press(step);
    await this.press('โปรไฟล์');
    await this.see('เป้าหมาย');
    await this.home();
  }
  async home() {
    await this.press('หน้าหลัก');
    // แท็บย้อนประวัติของเบราว์เซอร์ ซึ่งเสร็จช้ากว่าการกด
    await this.page.waitForURL(`${this.origin}/`);
  }
  /** กรอกน้ำหนักเองจากหน้าหลัก */
  async weigh(value) {
    await this.home();
    await this.press('บันทึกค่าเอง');
    await this.press('น้ำหนักและไขมัน');
    await this.fill('น้ำหนัก', String(value));
    await this.press('บันทึก');
    await this.see('บันทึกแล้ว');
  }
  /** ทุกอย่างที่โปรแกรมอ่านหน้าจอเข้าถึงได้จริงตามที่ Chromium รายงาน */
  async spoken() {
    const session = await this.page.context().newCDPSession(this.page);
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    await session.detach();
    return plain(nodes.filter((n) => !n.ignored).map((n) => n.name?.value ?? '').join('\n'));
  }
  noTroubles() {
    assert.deepEqual(this.troubles, []);
  }
}

/** รันแต่ละข้อในเบราว์เซอร์ที่ว่างเปล่าของตัวเอง แล้วสรุปผล ใส่คำค้นต่อท้ายคำสั่งเพื่อรันเฉพาะข้อที่ชื่อตรง */
export async function run(name, port, tests, { folder, base = '', atOnce = 1 } = {}) {
  const server = await serve({ port, folder, base });
  const browser = await playwright.chromium.launch();
  let failed = 0;
  const wanted = process.argv[2] ?? '';
  const waiting = tests.filter(([title]) => title.includes(wanted));
  const one = async ([title, options, test]) => {
    const started = Date.now();
    const context = await browser.newContext({ ...PHONE, ...options });
    context.setDefaultTimeout(8000);
    try {
      const page = await context.newPage();
      const app = new App(page, `http://localhost:${port}${base}`);
      const note = await test(app, { context, browser, server });
      console.log(`ผ่าน    ${name} · ${title}${note ? ` · ${note}` : ''} (${((Date.now() - started) / 1000).toFixed(1)} วินาที)`);
    } catch (error) {
      failed += 1;
      console.log(`ไม่ผ่าน ${name} · ${title}\n${String(error.stack ?? error).slice(0, 2500)}`);
    } finally {
      await context.close();
    }
  };
  await Promise.all(Array.from({ length: atOnce }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) await one(next);
  }));
  await browser.close();
  server.closeAllConnections();
  server.close();
  process.exitCode = failed ? 1 : 0;
}
