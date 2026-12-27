// รันทุกข้อก่อนรวมโค้ด ข้อที่ไม่ขึ้นต่อกันทำพร้อมกัน แล้วแสดงผลเต็มเฉพาะข้อที่ไม่ผ่าน
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ROOT } from './_files.mjs';

const bin = (name) => path.join(ROOT, 'node_modules/.bin', name);
const script = (name) => [process.execPath, [path.join(ROOT, 'scripts', `${name}.mjs`)]];
const CHECKS = [
  ['ชนิดข้อมูล', bin('tsc'), ['--noEmit']],
  ['ชนิดข้อมูลของชุดเว็บ', ...script('check-web-types')],
  ['กฎของโค้ด', bin('eslint'), ['.', '--max-warnings', '0']],
  ['กุญแจลับ', ...script('check-secrets')],
  ['HTTPS', ...script('check-http')],
  ['บันทึกการทำงาน', ...script('check-logs')],
  ['สายรัดอ่านอย่างเดียว', ...script('check-read-only')],
  ['ความคมชัดของสี', ...script('check-contrast')],
  ['การทดสอบ', bin('jest'), ['--maxWorkers', '2']],
  ['ชุดเผยแพร่', ...script('check-release')],
  ['ชุดเว็บในเบราว์เซอร์', ...script('test-web')],
];
const AT_ONCE = 2;

const run = ([name, command, args]) => new Promise((resolve) => {
  const started = Date.now();
  let output = '';
  const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, FORCE_COLOR: '0' } });
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  child.on('error', (error) => resolve({ name, ok: false, output: String(error) }));
  child.on('close', (code) => {
    console.log(`${code === 0 ? 'ผ่าน   ' : 'ไม่ผ่าน'} ${name} (${Math.round((Date.now() - started) / 1000)} วินาที)`);
    resolve({ name, ok: code === 0, output });
  });
});

const waiting = [...CHECKS];
const results = [];
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let next = waiting.shift(); next; next = waiting.shift()) results.push(await run(next));
}));
const failed = results.filter((r) => !r.ok);
for (const { name, output } of failed) console.error(`\n── ${name}\n${output.trim().slice(-8000)}`);
console.log(failed.length ? `\nไม่ผ่าน ${failed.length} จาก ${results.length} ข้อ` : `\nผ่านทั้ง ${results.length} ข้อ`);
process.exitCode = failed.length ? 1 : 0;
