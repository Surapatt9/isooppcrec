// ที่อยู่ของไฟล์สำรองที่ SQLite อ่านและเขียนได้ ในมือถือเป็นไฟล์ชั่วคราวของแอป ฝั่งเบราว์เซอร์อยู่ใน backupStore.web.ts
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

import type { MadeFile, NewBackup } from './names';
import { newExport } from './share';

const pathOf = (uri: string) => decodeURIComponent(uri.replace(/^file:\/\//, ''));

export async function newBackup(name: string): Promise<NewBackup> {
  const file = newExport(name);
  return {
    path: pathOf(file.uri),
    async finish(check) {
      if (check((await file.bytes()).slice(0, 16))) return { name: file.name, uri: file.uri };
      file.delete();
      return null;
    },
  };
}

/** คืน null เมื่อผู้ใช้ปิดหน้าเลือกไฟล์ */
export async function pickFile(): Promise<MadeFile | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  const asset = picked.assets?.[0];
  return asset ? { name: asset.name, uri: asset.uri } : null;
}

/** เปิดไฟล์ให้ SQLite อ่านระหว่างทำงานเท่านั้น */
export const withFile = <T>(file: MadeFile, work: (path: string) => Promise<T>): Promise<T> => work(pathOf(file.uri));

export function forgetFile(file: MadeFile): void {
  const copy = new File(file.uri);
  if (copy.exists) copy.delete();
}
