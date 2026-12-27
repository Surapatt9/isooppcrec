// เปิดชุดเว็บใน dist/ ที่เครื่องนี้เพื่อทดสอบ http://localhost นับเป็นที่ปลอดภัย จึงใช้ที่เก็บเข้ารหัสและออฟไลน์ได้
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './_files.mjs';

const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json',
  png: 'image/png', svg: 'image/svg+xml', ico: 'image/x-icon', ttf: 'font/ttf', wasm: 'application/wasm',
};

/** หัวข้อความจาก dist/_headers เพื่อให้ทดสอบด้วยกฎเดียวกับโฮสต์จริง */
function headersOf(folder) {
  const rules = [];
  for (const line of fs.readFileSync(path.join(folder, '_headers'), 'utf8').split('\n')) {
    if (line.startsWith('  ')) rules.at(-1).set.push(line.trim().split(/:\s(.*)/s).slice(0, 2));
    else if (line) rules.push({ path: line, set: [] });
  }
  return (url) => rules.filter((r) => (r.path.endsWith('*') ? url.startsWith(r.path.slice(0, -1)) : url === r.path)).flatMap((r) => r.set);
}

export function serve({ folder = path.join(ROOT, 'dist'), port = 8080, base = '' } = {}) {
  const extra = headersOf(folder);
  const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const inside = pathname.startsWith(`${base}/`) ? decodeURIComponent(pathname.slice(base.length)) : null;
    let file = inside === null ? null : path.join(folder, path.normalize(inside));
    let status = 200;
    if (!file?.startsWith(folder) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      // ไฟล์ที่ไม่มีต้องตอบ 404 ส่วนที่อยู่ของหน้าในแอปใช้ index.html
      status = inside !== null && !path.extname(inside) ? 200 : 404;
      file = path.join(folder, 'index.html');
    }
    for (const [name, value] of extra(pathname)) response.setHeader(name, value);
    response.writeHead(status, { 'Content-Type': TYPES[path.extname(file).slice(1)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8080);
  const base = (process.env.ISOOP_BASE_URL ?? '').replace(/\/+$/, '');
  await serve({ port, base });
  console.log(`เปิดที่ http://localhost:${port}${base}/`);
}
