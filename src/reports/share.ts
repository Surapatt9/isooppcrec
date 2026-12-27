// ไฟล์ส่งออกอยู่ในโฟลเดอร์ชั่วคราวของแอป เปิดหน้าบันทึกหรือแชร์ของมือถือ แล้วลบทิ้ง
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { MIME, type MadeFile } from './names';

export { exportName, type MadeFile } from './names';

const folder = () => new Directory(Paths.cache, 'exports');

export function newExport(name: string): File {
  if (!folder().exists) folder().create({ intermediates: true });
  const file = new File(folder(), name);
  if (file.exists) file.delete();
  return file;
}

export async function writeExport(name: string, text: string): Promise<MadeFile> {
  const file = newExport(name);
  file.create();
  file.write(text);
  return { name: file.name, uri: file.uri };
}

/** ลบไฟล์ที่ค้างจากครั้งก่อน เรียกตอนเปิดแอป เพราะ CSV กับ PDF ไม่ได้เข้ารหัส */
export function clearExports(): void {
  if (folder().exists) folder().delete();
}

export async function shareFile(file: MadeFile): Promise<void> {
  const extension = file.name.split('.').at(-1)!;
  await Sharing.shareAsync(file.uri, { mimeType: MIME[extension], dialogTitle: file.name });
  // บน Android แอปปลายทางอาจยังอ่านไฟล์อยู่ จึงรอลบตอนเปิดแอปครั้งหน้า
  if (Platform.OS === 'ios') clearExports();
}

/** ฝั่งเบราว์เซอร์ต้องให้ผู้ใช้กดอีกครั้งเมื่อสร้างไฟล์นาน ในมือถือไม่มีกรณีนี้ */
export const waitingFile = (): MadeFile | null => null;
export const onWaitingFile = (_listener: () => void): (() => void) => () => {};
export const dropWaitingFile = (): void => {};
