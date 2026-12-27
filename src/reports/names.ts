// ชื่อและชนิดของไฟล์ส่งออก ใช้ร่วมกันทั้งมือถือและเบราว์เซอร์
import { localDay, phoneTimezone } from '../engine/time';

export interface MadeFile {
  name: string;
  uri: string;
}

export const exportName = (what: string, extension: string): string =>
  `isoop-${what}-${localDay(Date.now(), phoneTimezone())}.${extension}`;

export const MIME: Record<string, string> = { csv: 'text/csv', pdf: 'application/pdf', json: 'application/json', isoop: 'application/octet-stream' };

export interface NewBackup {
  path: string;
  /** ตรวจเนื้อไฟล์ก่อนส่งออก check คืน false แล้วไฟล์จะถูกลบ */
  finish(check: (head: Uint8Array) => boolean): Promise<MadeFile | null>;
}
