// ในมือถือที่ติดตั้งจาก store ไม่มีเรื่องติดตั้ง ออฟไลน์ และรุ่นใหม่ ฝั่งเบราว์เซอร์อยู่ใน useWebApp.web.ts
import type { WebApp } from './webAppState';

/** null คือแอปในมือถือ */
export const useWebApp = (): WebApp | null => null;
export const webApp = {
  start: (): void => {},
  /** คืน false เมื่อผู้ใช้ไม่ติดตั้ง */
  install: async (): Promise<boolean> => false,
  keepData: async (): Promise<void> => {},
  copyLink: async (_path?: string): Promise<void> => {},
  shareLink: async (): Promise<'done' | 'cannot'> => 'cannot',
  followLinks: (_go: ((path: string) => void) | null): void => {},
  update: async (): Promise<void> => {},
  saveFile: async (): Promise<void> => {},
  dropFile: (): void => {},
};
