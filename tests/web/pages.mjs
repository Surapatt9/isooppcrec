// ทุกหน้าและทุกปุ่มในเบราว์เซอร์จริง: กดแล้วต้องมีอะไรเกิดขึ้น ทุกปุ่มมีชื่อ ไม่ล้นจอ และไม่มีข้อผิดพลาดใน console
import assert from 'node:assert/strict';
import { PHONE, run } from './_app.mjs';

const CONTROLS = '[role=button],[role=tab],[role=switch],[role=radio],[role=checkbox],[role=link],a,button';
/** ทำงานในหน้าเว็บ: รายการปุ่มที่กดได้ตอนนี้ เมื่อมีแผ่นเลื่อนเปิดอยู่นับเฉพาะบนแผ่น */
const list = (selector) => {
  const clean = (s) => (s ?? '').replace(/\u2060/g, '').trim();
  document.querySelectorAll('[data-at]').forEach((e) => e.removeAttribute('data-at'));
  return [...document.querySelectorAll(selector)].filter((e) => e.checkVisibility() && !e.closest('[inert],[aria-hidden=true]') && e.getBoundingClientRect().width).map((e, i) => {
    e.dataset.at = String(i);
    const role = e.getAttribute('role') ?? e.tagName.toLowerCase();
    const chosen = (role === 'radio' && e.ariaChecked === 'true') || (role === 'tab' && e.ariaSelected === 'true');
    const box = e.getBoundingClientRect();
    return { i, role, name: clean(e.getAttribute('aria-label')) || clean(e.innerText), idle: chosen || e.ariaDisabled === 'true' || e.disabled === true, small: Math.min(box.width, box.height) < 24 };
  });
};
/** รอจนหน้าจอหยุดเปลี่ยน แล้วคืนสภาพทั้งหมดของหน้า */
const settled = (page) => page.evaluate(async () => {
  const now = () => `${location.pathname}${location.search}|${window.happened}|${document.body.innerHTML.replace(/ data-at="\d+"/g, '')}`;
  let last = now();
  for (let same = 0, i = 0; same < 4 && i < 60; i++) {
    await new Promise((r) => setTimeout(r, 50));
    const next = now();
    same = next === last ? same + 1 : 0;
    last = next;
  }
  return last;
});
const shape = (name) => name.replace(/[\d.,:/–-]+/g, '#');
const seenSheets = new Set();

/** พื้นหลังของแผ่นเลื่อนกว้างเต็มจอแต่ถูกแผ่นบังตรงกลาง จึงกดที่มุมบนเหมือนผู้ใช้ */
const click = async (page, at) => {
  const button = page.locator(`[data-at="${at}"]`);
  const behind = await button.evaluate((e) => e.getBoundingClientRect().height >= innerHeight);
  await button.click({ timeout: 4000, ...(behind ? { position: { x: 5, y: 5 } } : {}) });
};

async function pressAll(app, urls) {
  const { page } = app;
  const report = { pressed: 0, dead: [], nameless: [], small: [], wide: [] };
  // หน้าต่างของระบบที่เปิดจากปุ่มนับเป็นผลของการกด
  await page.addInitScript(() => {
    window.happened = 0;
    window.print = () => { window.happened += 1; };
    navigator.clipboard.writeText = async () => { window.happened += 1; };
    navigator.share = async () => { window.happened += 1; };
    // ลิงก์ออกและโทรออก: ต้องไปที่อื่นจริง แต่การทดสอบไม่ตามไป
    window.addEventListener('click', (e) => {
      const link = e.target.closest?.('a[href]');
      if (!link || link.origin === location.origin) return;
      e.preventDefault();
      if (link.protocol === 'tel:' || (link.target === '_blank' && link.rel === 'noopener noreferrer')) window.happened += 1;
    }, true);
    window.addEventListener('click', (e) => { if (e.target.closest?.('a[download], input[type=file]')) window.happened += 1; }, true);
  });
  page.on('filechooser', () => page.evaluate(() => { window.happened += 1; }));
  const visit = async (url, path) => {
    const start = async () => {
      await app.open(url);
      await settled(page);
      for (const step of path) {
        await page.evaluate(list, CONTROLS);
        await click(page, step);
        await settled(page);
      }
      return page.evaluate(list, CONTROLS);
    };
    let all = await start();
    const shapes = all.map((c) => `${c.role} ${shape(c.name)}`);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (sideways > 0) report.wide.push(`${url} ${path.join('.')} เกิน ${sideways}`);
    let fresh = true;
    for (let n = 0; n < shapes.length; n++) {
      if (shapes.indexOf(shapes[n]) !== n) continue;
      // การกดก่อนหน้าอาจเปลี่ยนการตั้งค่า จึงดูสภาพล่าสุดก่อนว่าตัวเลือกนี้ถูกเลือกอยู่แล้วหรือไม่
      if (!fresh) all = await start();
      fresh = false;
      const control = all[n];
      const where = `${url} ${[...path, n].join('.')} ${control?.role} "${control?.name}"`;
      if (!control || control.idle) {
        fresh = true;
        continue;
      }
      if (!control.name) report.nameless.push(where);
      if (control.small) report.small.push(where);
      const before = await settled(page);
      await page.evaluate(list, CONTROLS);
      await click(page, n);
      report.pressed += 1;
      // เครื่องที่ทำหลายหน้าพร้อมกันตอบช้าได้ จึงให้เวลาก่อนตัดสินว่ากดแล้วไม่มีอะไรเกิดขึ้น
      let after = await settled(page);
      for (let more = 0; after === before && more < 8; more++) after = await settled(page);
      if (after === before) report.dead.push(where);
      const sheet = await page.evaluate(() => !!document.querySelector('[role=dialog]:not([inert] *)'));
      if (sheet && path.length < 2) {
        const inside = `${(await page.evaluate(list, CONTROLS)).map((c) => shape(c.name)).join('|')}`;
        if (!seenSheets.has(inside)) {
          seenSheets.add(inside);
          await visit(url, [...path, n]);
          fresh = false;
        }
      }
    }
  };
  for (const url of urls) await visit(url, []);
  return report;
}

const GROUPS = {
  หน้าหลัก: ['/'],
  สุขภาพ: ['/health', '/glucose', '/sleep'],
  โปรไฟล์: ['/profile', '/not-a-page'],
  รายละเอียด: ['/body', '/heart-rate', '/activity'],
  ประวัติ: ['/history', '/history?kind=glucose'],
  ตั้งค่า: ['/settings', '/login'],
  ความเป็นส่วนตัว: ['/privacy', '/consent/process_health_data'],
  อุปกรณ์: ['/device', '/device/setup', '/device/diagnostics'],
};
const everyPage = Object.values(GROUPS).flat();

await run('ทุกหน้า', 8106, [
  ...Object.entries(GROUPS).map(([group, urls]) => [`กดทุกปุ่ม: ${group}`, {}, async (app) => {
    await app.open();
    await app.welcome();
    await app.weigh(66.6);
    const report = await pressAll(app, urls);
    const { pressed, ...problems } = report;
    assert.deepEqual(problems, { dead: [], nameless: [], small: [], wide: [] });
    app.noTroubles();
    return `${pressed} ครั้ง`;
  }]),
  ...[['จอเล็ก', { viewport: { width: 320, height: 568 } }], ['แท็บเล็ต', { viewport: { width: 820, height: 1180 } }], ['คอมพิวเตอร์', { viewport: { width: 1440, height: 900 } }]].map(([size, options]) => [`ไม่ล้นและไม่ตัดคำ: ${size}`, options, async (app) => {
    await app.open();
    await app.welcome();
    await app.weigh(66.6);
    for (const url of everyPage) {
      await app.open(url);
      const wide = await app.page.evaluate(() => [document.documentElement.scrollWidth - innerWidth,
        [...document.querySelectorAll('[role=button],[role=tab]')].filter((e) => e.checkVisibility() && (e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1)).map((e) => e.innerText)]);
      assert.deepEqual(wide, [0, []], url);
    }
    app.noTroubles();
  }]),
  ['โหลดใหม่แล้วอยู่หน้าเดิมและแท็บเดิม', {}, async (app) => {
    await app.open();
    await app.welcome();
    const at = () => app.page.evaluate(() => [location.pathname, [...document.querySelectorAll('[role=tab][aria-selected=true]')].filter((e) => e.checkVisibility()).map((e) => e.ariaLabel)]);
    for (const [url, tab] of [['/', 'หน้าหลัก'], ['/health', 'สุขภาพ'], ['/glucose', 'สุขภาพ'], ['/history', 'ประวัติ'], ['/history?kind=glucose', 'ประวัติ'], ['/profile', 'โปรไฟล์']]) {
      await app.open(url);
      await app.reload();
      assert.deepEqual(await at(), [url.split('?')[0], [tab]]);
    }
    await app.open('/history?kind=glucose');
    await app.see('น้ำตาลในเลือด');
    app.noTroubles();
  }],
  ['ธีมสว่างและมืดตามที่เลือก และแถบของเบราว์เซอร์เปลี่ยนตาม', { ...PHONE, colorScheme: 'light' }, async (app) => {
    const colors = () => app.page.evaluate(() => [getComputedStyle(document.documentElement).backgroundColor, document.querySelector('meta[name=theme-color]').content]);
    await app.open();
    await app.welcome();
    const first = await colors();
    await app.open('/settings');
    await app.press('สว่าง');
    await app.page.waitForFunction((was) => getComputedStyle(document.documentElement).backgroundColor !== was, first[0]);
    const light = await colors();
    assert.notEqual(light[1], first[1]);
    await app.reload();
    assert.deepEqual(await colors(), light);
    await app.press('มืด');
    await app.page.waitForFunction((was) => getComputedStyle(document.documentElement).backgroundColor === was, first[0]);
  }],
], { atOnce: 4 });
