// ติดตั้งลงหน้าจอโฮม ใช้ออฟไลน์ และอัปเดต ของชุดเว็บ ตัวเก็บไฟล์ออฟไลน์อยู่ใน scripts/service-worker.js
import { useSyncExternalStore } from 'react';

import { dropWaitingFile, onWaitingFile, shareFile, waitingFile } from '@/reports/share.web';
import type { WebApp } from './webAppState';

const BASE = process.env.EXPO_BASE_URL ?? '';
const HOUR = 3_600_000;

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const agent = navigator.userAgent;
// iPad บอกตัวเองว่าเป็น Mac แต่มีจอสัมผัส
const ios = /iPhone|iPad|iPod/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const inApp = /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|TikTok|; wv\)/i.test(agent);
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

let prompt: InstallPrompt | null = null;
let waiting: ServiceWorker | null = null;
let state: WebApp = {
  installed: standalone(), how: inApp ? 'inApp' : ios ? 'ios' : 'menu', phone: ios || /Android/.test(agent), ios,
  offline: !!navigator.serviceWorker?.controller, safe: false, update: false, file: null,
};
const listeners = new Set<() => void>();
function set(change: Partial<WebApp>): void {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useWebApp = (): WebApp | null => useSyncExternalStore(subscribe, () => state, () => state);

// เหตุการณ์นี้มาครั้งเดียวและมาเร็ว จึงฟังตั้งแต่โหลดไฟล์
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  prompt = event as InstallPrompt;
  if (!inApp) set({ how: 'button' });
});
window.addEventListener('appinstalled', () => {
  prompt = null;
  set({ installed: true });
});
onWaitingFile(() => set({ file: waitingFile()?.name ?? null }));

function follow(registration: ServiceWorkerRegistration): void {
  const check = () => {
    // มีรุ่นเดิมทำงานอยู่จึงนับเป็นรุ่นใหม่ ครั้งแรกที่ติดตั้งไม่ต้องแจ้ง
    waiting = navigator.serviceWorker.controller ? registration.waiting : null;
    set({ update: !!waiting });
  };
  check();
  registration.addEventListener('updatefound', () => {
    registration.installing?.addEventListener('statechange', check);
  });
  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < HOUR) return;
    last = Date.now();
    void registration.update().catch(() => undefined);
  });
}

interface LaunchQueue {
  setConsumer(consumer: (launch: { targetURL?: string }) => void): void;
}
let go: ((path: string) => void) | null = null;
const linkTo = (path = '') => `${window.location.origin}${BASE}/${path}`;

/** ลิงก์ที่กดจากแอปอื่นขณะแอปเปิดอยู่ ใช้หน้าต่างเดิมแทนการเปิดซ้อน (launch_handler ใน manifest) */
function followLink(target: string | undefined): void {
  // ครั้งแรกที่เปิดแอป เบราว์เซอร์ส่งที่อยู่ของหน้านี้มาเอง
  if (!target || target === window.location.href || !target.startsWith(linkTo())) return;
  // ยังล็อกหรือเปิดฐานข้อมูลไม่ได้ ให้โหลดที่อยู่นั้นแทน หลังปลดล็อกจะได้หน้าที่ต้องการ
  if (!go) return window.location.assign(target);
  const path = `/${target.slice(linkTo().length).replace(/^\/+/, '')}`;
  go(path.replace(/^\/history(?=$|\?)/, '/(history)/history'));
}

let started = false;
export const webApp = {
  start(): void {
    if (started) return;
    started = true;
    (window as { launchQueue?: LaunchQueue }).launchQueue?.setConsumer(({ targetURL }) => followLink(targetURL));
    void navigator.storage?.persisted?.().then((safe) => set({ safe }), () => undefined);
    // ชุดพัฒนาไม่มีตัวเก็บไฟล์ออฟไลน์ เพื่อไม่ให้เห็นโค้ดเก่า
    if (__DEV__ || !navigator.serviceWorker) return;
    void navigator.serviceWorker.ready.then(() => set({ offline: true }));
    let reloading = false;
    let hadOne = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // รุ่นใหม่เริ่มทำงานแล้ว ไฟล์ของรุ่นเดิมถูกลบ ทุกหน้าต่างจึงต้องโหลดใหม่
      // ครั้งแรกสุดเป็นการติดตั้ง ยังไม่ใช่รุ่นใหม่ แต่ครั้งถัดไปใช่ แม้หน้าเดิมจะเปิดค้างไว้ตลอด
      if (!hadOne) {
        hadOne = true;
        return;
      }
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
    void navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/`, updateViaCache: 'none' }).then(follow, () => undefined);
  },
  async install(): Promise<boolean> {
    if (!prompt) return false;
    const { outcome } = await prompt.prompt();
    // หน้าต่างติดตั้งเปิดได้ครั้งเดียวต่อเหตุการณ์
    prompt = null;
    if (outcome === 'accepted') set({ installed: true });
    else set({ how: 'menu' });
    return outcome === 'accepted';
  },
  /** ขอไม่ให้เบราว์เซอร์ล้างข้อมูลเอง เรียกเมื่อผู้ใช้เริ่มเก็บข้อมูลจริงแล้ว */
  async keepData(): Promise<void> {
    const safe = (await navigator.storage?.persist?.().catch(() => false)) ?? false;
    set({ safe });
  },
  copyLink: async (path?: string): Promise<void> => navigator.clipboard.writeText(linkTo(path)),
  /** cannot คือที่นี่ไม่มีหน้าแชร์ ผู้เรียกต้องคัดลอกให้แทน */
  async shareLink(): Promise<'done' | 'cannot'> {
    if (!navigator.share) return 'cannot';
    // ผู้ใช้ปิดหน้าแชร์เองไม่ใช่ข้อผิดพลาด
    return navigator.share({ title: 'isoop', url: linkTo() }).then(() => 'done', (error: Error) => (error.name === 'AbortError' ? 'done' : 'cannot'));
  },
  /** null คือยังเปลี่ยนหน้าไม่ได้ */
  followLinks(to: ((path: string) => void) | null): void {
    go = to;
  },
  async update(): Promise<void> {
    waiting?.postMessage('use-new-version');
  },
  async saveFile(): Promise<void> {
    const file = waitingFile();
    if (file) await shareFile(file);
  },
  dropFile: dropWaitingFile,
};
