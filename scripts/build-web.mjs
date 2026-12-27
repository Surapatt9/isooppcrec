// สร้างชุดเว็บที่ติดตั้งได้ลงใน dist/ พร้อมวางบนโฮสต์ที่มี HTTPS ใดก็ได้
// วางใต้โฟลเดอร์ย่อย เช่น GitHub Pages: ISOOP_BASE_URL=/ชื่อโฟลเดอร์ npm run build:web
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { loadEnvFile } from 'node:process';
import { read, ROOT } from './_files.mjs';

if (fs.existsSync(path.join(ROOT, '.env'))) loadEnvFile(path.join(ROOT, '.env'));
const base = (process.env.ISOOP_BASE_URL ?? '').replace(/\/+$/, '');
if (base && !/^\/[\w./-]+$/.test(base)) throw new Error('ISOOP_BASE_URL ต้องขึ้นต้นด้วย / เช่น /isoop');
const out = path.resolve(ROOT, process.argv[2] ?? 'dist');
const cloud = process.env.EXPO_PUBLIC_SUPABASE_URL ? new URL(process.env.EXPO_PUBLIC_SUPABASE_URL).origin : '';

/** หน้าเว็บติดต่อได้เฉพาะโฮสต์ของตัวเองกับ Supabase ที่ตั้งไว้ และไม่รันสคริปต์จากที่อื่น */
const POLICY = [
  "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "worker-src 'self'", `connect-src 'self'${cloud ? ` ${cloud} ${cloud.replace('http', 'ws')}` : ''}`,
  "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: blob:", "manifest-src 'self'", "base-uri 'none'", "form-action 'none'",
].join('; ');

const write = (name, text) => fs.writeFileSync(path.join(out, name), text);
const list = () => fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => path.relative(out, path.join(f.parentPath, f.name)).split(path.sep).join('/')).sort();

fs.rmSync(out, { recursive: true, force: true });
await promisify(execFile)(path.join(ROOT, 'node_modules/.bin/expo'), ['export', '--platform', 'web', '--output-dir', out], {
  cwd: ROOT, maxBuffer: 1 << 26,
  env: { ...process.env, ISOOP_BASE_URL: base, CI: '1', EXPO_NO_TELEMETRY: '1', NODE_ENV: 'production' },
});

// โฮสต์หลายแห่งข้ามโฟลเดอร์ชื่อ node_modules ตอนอัปโหลด ฟอนต์และฐานข้อมูลจะหายไปทั้งชุด
fs.renameSync(path.join(out, 'assets/node_modules'), path.join(out, 'assets/packages'));
for (const file of list().filter((f) => f.endsWith('.js'))) {
  const code = fs.readFileSync(path.join(out, file), 'utf8');
  if (code.includes('assets/node_modules/')) write(file, code.replaceAll('assets/node_modules/', 'assets/packages/'));
}

let html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
for (const mark of ['<!-- build-web:csp -->', '%BASE%']) if (!html.includes(mark)) throw new Error(`public/index.html ไม่มี ${mark}`);
html = html.replace('<!-- build-web:csp -->', `<meta http-equiv="Content-Security-Policy" content="${POLICY}" />`).replaceAll('%BASE%', base);
write('index.html', html);
// GitHub Pages ใช้ 404.html กับที่อยู่ที่ไม่มีไฟล์ และข้ามโฟลเดอร์ที่ขึ้นต้นด้วย _ ถ้าไม่มี .nojekyll
write('404.html', html);
write('.nojekyll', '');
// Netlify และ Cloudflare Pages
write('_redirects', `${base}/* ${base}/index.html 200\n`);
write('_headers', `${base}/*
  Content-Security-Policy: ${POLICY}; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000
${base}/sw.js
  Cache-Control: no-cache
${base}/_expo/*
  Cache-Control: public, max-age=31536000, immutable
`);

const SERVER_ONLY = new Set(['404.html', '.nojekyll', '_redirects', '_headers', 'metadata.json']);
const files = list().filter((f) => !SERVER_ONLY.has(f) && !f.endsWith('.map'));
const hash = createHash('sha256');
let bytes = 0;
for (const file of files) {
  const content = fs.readFileSync(path.join(out, file));
  bytes += content.length;
  hash.update(file).update(content);
}
const worker = read('scripts/service-worker.js');
const version = hash.update(worker).digest('hex').slice(0, 16);
write('sw.js', worker.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)));
fs.rmSync(path.join(out, 'metadata.json'), { force: true });
console.log(`สร้างแล้ว: ${path.relative(ROOT, out) || out} รุ่น ${version} จำนวน ${files.length} ไฟล์ ${(bytes / 1048576).toFixed(1)} MB${cloud ? ` คลาวด์ ${cloud}` : ' ไม่ได้ตั้งค่าคลาวด์'}`);
