import { en } from '@/i18n/en';
import { OVERRIDES } from '@/i18n/platform.web';
import { th } from '@/i18n/th';

const slots = (text: string) => [...text.matchAll(/\{(\w+)/g)].map((m) => m[1]).sort();

it('ภาษาไทยและอังกฤษมีข้อความครบและใช้ตัวแปรชุดเดียวกัน', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(th).sort());
  const different = Object.entries(th).filter(([key, text]) => {
    const other = new Set(slots(en[key as keyof typeof en]));
    return new Set(slots(text)).size !== other.size || slots(text).some((s) => !other.has(s));
  });
  expect(different.map(([key]) => key)).toEqual([]);
});

it('ข้อความเฉพาะเบราว์เซอร์มีครบสองภาษา และใช้ตัวแปรที่ข้อความหลักส่งมาให้เท่านั้น', () => {
  expect(Object.keys(OVERRIDES.en).sort()).toEqual(Object.keys(OVERRIDES.th).sort());
  for (const [key, text] of [...Object.entries(OVERRIDES.th), ...Object.entries(OVERRIDES.en)]) {
    expect(th).toHaveProperty([key]);
    const known = slots(th[key as keyof typeof th]);
    expect(slots(text!).filter((s) => !known.includes(s))).toEqual([]);
  }
});
