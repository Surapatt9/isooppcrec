// สร้างชุดเผยแพร่ทุกระบบแล้วค้นหาอุปกรณ์จำลอง ชุดที่ผู้ใช้ได้รับต้องไม่มีค่าจำลองอยู่เลย
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { finish, read, ROOT } from './_files.mjs';

const marker = /MOCK_MARKER = '([^']+)'/.exec(read('src/devices/adapters/mockAdapter.ts'))[1];
/** ข้อความที่ต้องมีแน่ ๆ ถ้าหาไม่พบแปลว่าค้นผิดที่ ไม่ใช่ว่าชุดนี้สะอาด */
const SURE = 'onboarding.done';
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-release-'));
try {
  // ไม่แปลงเป็น bytecode และไม่ย่อโค้ด เนื้อหาเท่าเดิมแต่ค้นได้ตรงตัวและเร็วกว่า
  await promisify(execFile)(
    path.join(ROOT, 'node_modules/.bin/expo'),
    ['export', '--platform', 'web', '--platform', 'ios', '--platform', 'android', '--no-bytecode', '--no-minify', '--output-dir', out],
    { cwd: ROOT, env: { ...process.env, CI: '1', EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1', NODE_ENV: 'production' }, maxBuffer: 1 << 26 },
  );
  const bundles = fs.readdirSync(out, { recursive: true }).filter((f) => /\.(js|hbc)$/.test(f));
  const problems = ['web', 'ios', 'android'].filter((p) => !bundles.some((f) => f.includes(`${p}${path.sep}`))).map((p) => `ไม่มีชุดของ ${p}`);
  for (const file of bundles) {
    const code = fs.readFileSync(path.join(out, file), 'latin1');
    if (code.includes(marker) || /MockInspector|MockAdapter/.test(code)) problems.push(`${file} มีอุปกรณ์จำลอง`);
  }
  if (!bundles.some((f) => fs.readFileSync(path.join(out, f), 'latin1').includes(SURE))) problems.push('อ่านชุดเผยแพร่ไม่ได้ จึงยืนยันไม่ได้ว่าไม่มีอุปกรณ์จำลอง');
  finish(`ชุดเผยแพร่เว็บ iOS และ Android (${bundles.length} ไฟล์) ไม่มีอุปกรณ์จำลอง`, problems);
} catch (error) {
  finish('', [`สร้างชุดเผยแพร่ไม่สำเร็จ\n${String(error.stderr || error.message).slice(-3000)}`]);
} finally {
  fs.rmSync(out, { recursive: true, force: true });
}
