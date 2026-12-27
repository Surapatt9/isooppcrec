// ภาษาและหน่วยที่แสดง เปลี่ยนแล้วทุกหน้าที่ใช้ useT หรือ useFormat จะวาดใหม่เอง
import { useMemo, useSyncExternalStore } from 'react';

import type { Display } from '../db/profile';
import { en } from './en';
import { makeFormat, type Format } from './format';
import { OVERRIDES } from './platform';
import { th } from './th';

export type { Format, Shown } from './format';
export type Language = Display['language'];
export type TextKey = keyof typeof th;
export type Params = Record<string, string | number>;
export type Translate = (key: TextKey, params?: Params) => string;

const TEXTS = { th, en } as const;

export function translate(language: Language, key: TextKey, params: Params = {}): string {
  // คีย์ที่ประกอบจากข้อมูลภายนอก เช่น ชื่อกีฬา อาจไม่มีข้อความ
  return (OVERRIDES[language][key] ?? TEXTS[language][key] ?? key).replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
}

let display: Display = {
  theme: 'dark', language: 'th', calendar: 'buddhist', glucose: 'mg/dL', weight: 'kg', distance: 'km', temperature: '°C',
};
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const currentDisplay = (): Display => display;
export function setDisplay(next: Display): void {
  display = next;
  listeners.forEach((l) => l());
}

/** ใช้นอกหน้าจอ เช่น ตอนสร้างไฟล์ ในหน้าจอให้ใช้ useT */
export const t: Translate = (key, params) => translate(display.language, key, params);
export const currentFormat = (): Format => makeFormat(display, t);

export const useDisplay = (): Display => useSyncExternalStore(subscribe, currentDisplay);

export function useT(): Translate {
  const { language } = useDisplay();
  return useMemo(() => (key, params) => translate(language, key, params), [language]);
}

export function useFormat(): Format {
  const now = useDisplay();
  return useMemo(() => makeFormat(now, (key, params) => translate(now.language, key, params)), [now]);
}
