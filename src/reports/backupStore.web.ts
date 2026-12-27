// ไฟล์สำรองในเบราว์เซอร์อยู่ในหน่วยความจำของ worker ฐานข้อมูล ไม่ลงดิสก์
import { memoryFiles } from '../db/storage.web';
import type { MadeFile, NewBackup } from './names';
import { writeExport } from './share.web';

const PATH = '/backup.isoop';
/** ไฟล์ที่ผู้ใช้เลือกมา อ่านจากเครื่องเมื่อจำเป็นเท่านั้น */
const picked = new Map<string, File>();

export async function newBackup(name: string): Promise<NewBackup> {
  await memoryFiles.take(PATH);
  return {
    path: PATH,
    async finish(check) {
      const bytes = await memoryFiles.take(PATH);
      return bytes && check(bytes.subarray(0, 16)) ? writeExport(name, bytes) : null;
    },
  };
}

export function pickFile(): Promise<MadeFile | null> {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', hidden: true });
    const finish = (file: File | null) => {
      input.remove();
      picked.clear();
      if (!file) return resolve(null);
      const uri = `picked:${file.name}`;
      picked.set(uri, file);
      resolve({ name: file.name, uri });
    };
    input.addEventListener('change', () => finish(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => finish(null));
    // Safari ไม่ส่งเหตุการณ์ของช่องเลือกไฟล์ที่ไม่ได้อยู่ในหน้า
    document.body.append(input);
    input.click();
  });
}

export async function withFile<T>(file: MadeFile, work: (path: string) => Promise<T>): Promise<T> {
  const chosen = picked.get(file.uri);
  if (!chosen) throw new Error('file_gone');
  await memoryFiles.put(PATH, new Uint8Array(await chosen.arrayBuffer()));
  try {
    return await work(PATH);
  } finally {
    await memoryFiles.take(PATH);
  }
}

export const forgetFile = (file: MadeFile): void => void picked.delete(file.uri);
