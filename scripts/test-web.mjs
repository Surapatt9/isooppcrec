// สร้างชุดเว็บแล้วทดสอบใน Chromium จริง แต่ละไฟล์ใน tests/web/ เปิดโฮสต์ของตัวเองจึงทำพร้อมกันได้
// npm run test:web           ทุกไฟล์
// npm run test:web -- lock   เฉพาะไฟล์ที่ระบุ โดยใช้ dist/ ที่มีอยู่
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './_files.mjs';

const run = (file, args = []) => new Promise((resolve) => {
  let output = '';
  const child = spawn(process.execPath, [path.join(ROOT, file), ...args], { cwd: ROOT });
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  child.on('close', (code) => resolve({ ok: code === 0, output }));
});

const only = process.argv.slice(2);
const all = fs.readdirSync(path.join(ROOT, 'tests/web')).filter((f) => f.endsWith('.mjs') && !f.startsWith('_'));
const unknown = only.filter((name) => !all.includes(`${name}.mjs`));
if (unknown.length) throw new Error(`ไม่มี tests/web/${unknown.join(', ')}.mjs`);
let failed = 0;
const show = ({ ok, output }) => {
  if (!ok) failed += 1;
  console.log(output.trim());
};

if (!only.length) show(await run('scripts/build-web.mjs'));
if (!failed) {
  // หน้าที่กดทุกปุ่มใช้เครื่องเต็มที่ จึงทำแยกจากไฟล์อื่น
  const waiting = (only.length ? only.map((name) => `${name}.mjs`) : all).sort((a, b) => Number(a === 'pages.mjs') - Number(b === 'pages.mjs'));
  const light = waiting.filter((f) => f !== 'pages.mjs');
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let next = light.shift(); next; next = light.shift()) show(await run(`tests/web/${next}`));
  }));
  if (waiting.includes('pages.mjs')) show(await run('tests/web/pages.mjs'));
}
console.log(failed ? `\nไม่ผ่าน ${failed} ไฟล์` : '\nผ่านทุกไฟล์');
process.exitCode = failed ? 1 : 0;
