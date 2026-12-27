// ข้อความที่ต่างกันตามที่ใช้งาน ในมือถือใช้ข้อความหลักทั้งหมด ฝั่งเบราว์เซอร์อยู่ใน platform.web.ts
import type { th } from './th';

type Overrides = Partial<Record<keyof typeof th, string>>;
export const OVERRIDES: Record<'th' | 'en', Overrides> = { th: {}, en: {} };
