// สิ่งที่ต้องคุยกับเบราว์เซอร์ มีชื่อตรงกับ system.ts ครบ
import type { HostInstance } from 'react-native';
import { enableScreens } from 'react-native-screens';

// แท็บที่ไม่ได้เปิดอยู่ต้องซ่อนจริง ไม่เช่นนั้นโปรแกรมอ่านหน้าจอและปุ่ม Tab จะเข้าไปถึง
enableScreens();

const element = (target: HostInstance | null) => target as unknown as HTMLElement | null;

/** สีแถบด้านบนของเบราว์เซอร์และแป้นพิมพ์ต้องเข้ากับธีมของแอป */
export function applyTheme(theme: 'system' | 'light' | 'dark', background: string): void {
  const root = document.documentElement;
  root.style.colorScheme = theme === 'system' ? 'light dark' : theme;
  root.style.backgroundColor = background;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
}

interface CloseWatcher extends EventTarget {
  destroy(): void;
}
/** ปุ่มย้อนกลับของ Android และปุ่ม Esc คืนฟังก์ชันสำหรับเลิกฟัง */
export function onSystemBack(back: () => void): () => void {
  const Watcher = (window as unknown as { CloseWatcher?: new () => CloseWatcher }).CloseWatcher;
  if (Watcher) {
    let watcher: CloseWatcher;
    const start = () => {
      watcher = new Watcher();
      watcher.addEventListener('close', () => {
        // ใช้ได้ครั้งเดียว ถ้าแผ่นยังเปิดอยู่ต้องเริ่มใหม่
        start();
        back();
      });
    };
    start();
    return () => watcher.destroy();
  }
  const key = (event: KeyboardEvent) => {
    if (event.key === 'Escape') back();
  };
  window.addEventListener('keydown', key);
  return () => window.removeEventListener('keydown', key);
}

export function focusOn(target: HostInstance | null): void {
  const node = element(target);
  if (!node) return;
  node.tabIndex = -1;
  node.style.outline = 'none';
  node.focus({ preventScroll: true });
}

/** เนื้อหาหลังแผ่นหรือหน้าล็อกกดไม่ได้และไม่ถูกอ่าน ทั้งด้วยเมาส์ แป้นพิมพ์ และโปรแกรมอ่านหน้าจอ */
export function setInert(target: HostInstance | null, on: boolean): void {
  const node = element(target);
  if (node) node.inert = on;
}

/** เป็นลิงก์จริงของเบราว์เซอร์ จึงกดค้างเพื่อคัดลอกหรือเปิดแท็บใหม่ได้ ปลายทางไม่รู้ว่ามาจากหน้าใด */
export const linkProps = (url: string): object => ({
  href: url, ...(url.startsWith('https:') ? { hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } } : {}),
});

/** กันจอดับระหว่างวัดสด เบราว์เซอร์ยกเลิกเองเมื่อสลับหน้า จึงขอใหม่เมื่อกลับมา คืนฟังก์ชันสำหรับเลิก */
export function keepAwake(): () => void {
  let lock: WakeLockSentinel | null = null;
  let on = true;
  const ask = () => {
    if (document.visibilityState !== 'visible') return;
    navigator.wakeLock?.request('screen').then(
      (got) => {
        if (on) lock = got;
        else void got.release();
      },
      // แบตเหลือน้อยหรือเครื่องไม่รองรับ จอดับตามปกติ
      () => undefined,
    );
  };
  ask();
  document.addEventListener('visibilitychange', ask);
  return () => {
    on = false;
    document.removeEventListener('visibilitychange', ask);
    void lock?.release();
  };
}

/** หน้าปกใน public/index.html แสดงจนกว่าแอปพร้อม */
export const hideCover = (): void => document.getElementById('cover')?.remove();
