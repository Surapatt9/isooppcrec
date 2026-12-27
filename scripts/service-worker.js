// ตัวเก็บไฟล์ของแอปไว้ใช้ออฟไลน์ scripts/build-web.mjs เติมรุ่นและรายชื่อไฟล์แล้วบันทึกเป็น dist/sw.js
// เก็บเฉพาะไฟล์ของแอป ข้อมูลสุขภาพไม่ผ่านที่นี่ และคำขอไปที่อื่น เช่น คลาวด์ ไม่ถูกแตะ
const VERSION = '__VERSION__';
const FILES = __FILES__;

// ชื่อเดิมของแอป คงไว้เพื่อให้รุ่นใหม่ลบไฟล์ของรุ่นเก่าได้
const PREFIX = 'loop-health-files-';
const CACHE = PREFIX + VERSION;
const root = new URL('./', self.location.href);
const page = new URL('index.html', root).href;
const known = new Set(FILES.map((file) => new URL(file, root).href));

self.addEventListener('install', (event) => {
  // ได้ไม่ครบทุกไฟล์ถือว่าติดตั้งไม่สำเร็จ รุ่นเดิมยังทำงานต่อ
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([...known].map((url) => new self.Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'use-new-version') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(root.href)) return;
  // ทุกหน้าเป็นไฟล์เดียวกัน แอปเลือกหน้าจากที่อยู่เอง
  const wanted = request.mode === 'navigate' ? page : url.origin + url.pathname;
  if (!known.has(wanted)) return;
  event.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(wanted);
    return saved ?? fetch(request);
  })());
});
