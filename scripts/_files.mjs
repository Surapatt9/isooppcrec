// ตัวช่วยของสคริปต์ตรวจ: เดินดูไฟล์ของโปรเจกต์และสรุปผล
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', '.expo', 'ios', 'android', 'dist', '.temp', '.branches']);

/** ไฟล์ข้อความใต้โฟลเดอร์ที่ระบุ โฟลเดอร์ ios และ android ชั้นนอกสุดสร้างอัตโนมัติจึงข้าม แต่ใน modules/ ไม่ข้าม */
export function files(dirs, pattern) {
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const file = path.posix.join(dir, entry.name);
      const generated = SKIP.has(entry.name) && !(file.startsWith('modules/') && (entry.name === 'ios' || entry.name === 'android'));
      if (entry.isDirectory()) {
        if (!generated) walk(file);
      } else if (pattern.test(file)) found.push(file);
    }
  };
  dirs.forEach(walk);
  return found.sort();
}

export const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

/** ตัดคอมเมนต์ออกก่อนค้นหา โดยคงเลขบรรทัดไว้ */
export const withoutComments = (code) =>
  code.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

/** ทุกที่ที่ตรงกับรูปแบบ ในรูป ไฟล์:บรรทัด */
export function matches(file, code, pattern) {
  return code.split('\n').flatMap((line, i) => (pattern.test(line) ? [`${file}:${i + 1}`] : []));
}

export function finish(ok, problems) {
  if (!problems.length) return console.log(`ผ่าน: ${ok}`);
  console.error(`ไม่ผ่าน:\n${problems.map((p) => `  ${p}`).join('\n')}`);
  process.exitCode = 1;
}
