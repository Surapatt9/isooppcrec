// ค่าทุกตัวมาจาก design/tokens.json ไฟล์เดียว แก้ที่นั่นแล้วทั้งแอปเปลี่ยนตาม
import tokens from '../../design/tokens.json';

export type Colors = typeof tokens.color.dark;
export type Tone = keyof Colors;
export const colors: Record<'dark' | 'light', Colors> = tokens.color;

export const type = tokens.type;
export type TextKind = keyof typeof type;

export const { radius, touch, motion, layout } = tokens;
export const ring = { sweep: tokens.ring.sweep, start: tokens.ring.start, trackOpacity: tokens.ring.trackOpacity };

export type Weight = 400 | 500 | 600 | 700;

/** ชื่อไฟล์ตัวอักษรที่โหลดใน src/app/_layout.tsx แต่ละน้ำหนักเป็นคนละไฟล์ จึงไม่ใช้ fontWeight */
export const fonts: Record<'text' | 'number', Record<Weight, string>> = {
  text: { 400: 'IBMPlexSansThai_400Regular', 500: 'IBMPlexSansThai_500Medium', 600: 'IBMPlexSansThai_600SemiBold', 700: 'IBMPlexSansThai_700Bold' },
  number: {
    400: 'IBMPlexSansCondensed_500Medium', 500: 'IBMPlexSansCondensed_500Medium',
    600: 'IBMPlexSansCondensed_600SemiBold', 700: 'IBMPlexSansCondensed_700Bold',
  },
};
