// ไฟล์ส่งออกในเบราว์เซอร์อยู่ในหน่วยความจำ เปิดหน้าแชร์ของมือถือ หรือดาวน์โหลดเมื่อแชร์ไม่ได้
import { MIME, type MadeFile } from './names';

export { exportName, type MadeFile } from './names';

const made = new Map<string, Blob>();
const extensionOf = (name: string) => name.split('.').at(-1)!;

export async function writeExport(name: string, content: string | Uint8Array<ArrayBuffer>): Promise<MadeFile> {
  made.clear();
  const uri = `memory:${name}`;
  made.set(uri, new Blob([content], { type: MIME[extensionOf(name)] }));
  return { name, uri };
}

export function clearExports(): void {
  made.clear();
  setWaiting(null);
}

let waiting: MadeFile | null = null;
const listeners = new Set<() => void>();
function setWaiting(next: MadeFile | null): void {
  waiting = next;
  listeners.forEach((l) => l());
}
/** ไฟล์ที่เบราว์เซอร์ไม่ยอมเปิดหน้าแชร์ให้ เพราะสร้างนานเกินไปหลังการกด ผู้ใช้ต้องกดอีกครั้ง */
export const waitingFile = (): MadeFile | null => waiting;
export function onWaitingFile(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const dropWaitingFile = (): void => clearExports();

function download(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  // Safari ยังอ่านไฟล์อยู่หลังกด จึงรอก่อนปล่อย
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** พิมพ์จากหน้านี้เอง เพราะ iPhone พิมพ์หน้าต่างย่อยไม่ได้ ส่วนอื่นของแอปถูกซ่อนเฉพาะตอนพิมพ์ */
async function printPage(name: string, html: string): Promise<void> {
  document.getElementById('print')?.remove();
  document.getElementById('print-rules')?.remove();
  const page = new DOMParser().parseFromString(html, 'text/html');
  const css = page.querySelector('style')?.textContent ?? '';
  const host = Object.assign(document.createElement('div'), { id: 'print', lang: page.documentElement.lang });
  const inside = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  // @page ใช้ได้เฉพาะนอก shadow root ส่วนที่เหลืออยู่ข้างในเพื่อไม่ให้ปนกับรูปแบบของแอป
  style.textContent = css.replace(/@page\{[^}]*\}/, '').replace(/(^|\})\s*body\{/, '$1:host{');
  inside.append(style, ...page.body.childNodes);
  const rules = Object.assign(document.createElement('style'), { id: 'print-rules' });
  rules.textContent = `${/@page\{[^}]*\}/.exec(css)?.[0] ?? ''}
#print{display:none}@media print{html,body{height:auto!important;overflow:visible!important;background:#fff!important}body>*{display:none!important}#print{display:block!important}}`;
  document.head.append(rules);
  document.body.append(host);
  const title = document.title;
  // ชื่อหน้ากลายเป็นชื่อไฟล์ PDF
  document.title = name.replace(/\.pdf$/, '');
  const done = () => {
    host.remove();
    rules.remove();
    document.title = title;
  };
  window.addEventListener('afterprint', done, { once: true });
  window.print();
}

export async function shareFile(file: MadeFile): Promise<void> {
  const blob = made.get(file.uri);
  if (!blob) throw new Error('file_gone');
  if (extensionOf(file.name) === 'pdf') {
    await printPage(file.name, await blob.text());
    return clearExports();
  }
  const files = [new File([blob], file.name, { type: blob.type })];
  // คอมพิวเตอร์ดาวน์โหลดตรงสะดวกกว่า ส่วนมือถือให้เลือกที่เก็บเองในหน้าแชร์
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files });
    } catch (error) {
      const { name } = error as Error;
      if (name === 'NotAllowedError') return setWaiting(file);
      // ผู้ใช้ปิดหน้าแชร์เอง ไม่ใช่ข้อผิดพลาด
      if (name !== 'AbortError') download(file.name, blob);
    }
  } else {
    download(file.name, blob);
  }
  clearExports();
}
