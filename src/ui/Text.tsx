// ขนาดและน้ำหนักตัวอักษรตาม DESIGN_SYSTEM หัวข้อ 4
import type { ReactNode } from 'react';
import { Text as NativeText, type StyleProp, type TextProps as NativeTextProps, type TextStyle } from 'react-native';

import { useColors } from './theme';
import { fonts, type, type TextKind, type Tone, type Weight } from './tokens';

export interface TextProps extends Pick<NativeTextProps, 'numberOfLines' | 'selectable' | 'accessibilityLiveRegion' | 'accessibilityLabel' | 'testID' | 'id'> {
  kind?: TextKind;
  tone?: Tone;
  weight?: Weight;
  align?: TextStyle['textAlign'];
  /** ขนาดเฉพาะจุด เช่น ตัวเลขในวงคะแนน */
  size?: number;
  line?: number;
  /** ใช้ตัวเลขทรงแคบโดยไม่เปลี่ยนขนาด */
  number?: boolean;
  heading?: boolean;
  /** ลำดับหัวข้อในชุดเว็บ ชื่อหน้าเป็น 1 หัวข้อย่อยเป็น 2 */
  level?: 1 | 2;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
}

// ภาษาไทยไม่มีช่องว่างระหว่างคำ คำประสมในรายการนี้ต้องไม่ถูกตัดขึ้นบรรทัดใหม่ เครื่องหมาย | คือจุดที่ห้ามตัด
const GLUE = (
  'ลาย|นิ้ว|มือ ใส่|นอน ซิงก์|ก่อน มี|อยู่|แล้ว ทั้ง|สาม แม่|แบบ แหล่ง|เดียว เฝ้า|ระวัง ช่วง|ห่าง พร้อม|กัน ต่าง|กัน ต่อ|วัน ต่อ|สัปดาห์ ลด|ลง เพิ่ม|ขึ้น เครื่อง|วัด ความ|แม่น|ยำ แปล|ว่า น้อย|กว่า มาก|กว่า ต่ำ|กว่า สูง|กว่า ยิ่ง|สัมพันธ์ เหตุ|ฉุก|เฉิน ความ|คม|ชัด คม|ชัด ตั้ง|ค่า ซิ|งก์ สำ|รอง ตัว|อย่าง เมื่อ|วาน เมื่อ|คืน วัน|นี้ คืน|นี้ ตอน|นี้ สาย|รัด ย้อน|หลัง ค่า|เฉลี่ย ช่วง|ปกติ ขณะ|พัก เข้า|นอน เป้า|หมาย น้ำ|หนัก น้ำ|ตาล แจ้ง|เตือน เชื่อม|ต่อ มือ|ถือ ความ|ดัน ผู้|ผลิต ปาน|กลาง ครั้ง|แรก ทุก|ครั้ง ตื่น|นอน เจาะ|ปลาย|นิ้ว ฟื้น|ตัว ออก|กำลัง|กาย ต้น|ทาง ความ|เป็น|ส่วน|ตัว ตัว|บน ตัว|ล่าง สุข|ภาพ|ไหม ผิด|พลาด เปิด|แอป|ใหม่'
)
  .split(' ')
  .map((w) => [w.replace(/\|/g, ''), w.replace(/\|/g, '\u2060')] as const)
  .sort((a, b) => b[0].length - a[0].length);
/** ตัวเลขอยู่บรรทัดเดียวกับหน่วยเสมอ */
const UNIT =
  /(\d%?) (?=(?:คืน|วัน|ชม\.|นาที|วินาที|ครั้ง|ก้าว|สัปดาห์|เดือน|ปี|ชนิด|รายการ|กก\.|ซม\.|กม\.|ชั่วโมง|คะแนน|จุด|ค่า|หมวด|แหล่ง|หน้า|เมตร|รอบ|เครื่อง|อย่าง|ตัวอักษร|หลัก|น\.|[มกพสตธ]\.[คพยส]\.|มี\.ค\.|เม\.ย\.|มิ\.ย\.|ms\b|kcal\b|mg|mmol))/g;

const JOINER = '\u2060';
const cache = new Map<string, string>();

export function glue(text: string): string {
  const known = cache.get(text);
  if (known !== undefined) return known;
  let out = text;
  if (/[\u0E00-\u0E7F]/.test(text)) {
    for (const [word, joined] of GLUE) if (out.includes(word)) out = out.split(word).join(joined);
    out = out.replace(/G Band/g, 'G\u00A0Band').replace(UNIT, '$1\u00A0');
  }
  if (cache.size > 2000) cache.clear();
  cache.set(text, out);
  return out;
}

/** ฟอนต์ตัวเลขไม่มีอักษรไทย หน่วยที่ต่อท้ายตัวเลขจึงต้องใช้ฟอนต์ข้อความ ไม่เช่นนั้นมือถือจะหยิบฟอนต์อื่นมาแทน */
const THAI_RUN = /([\u0E00-\u0E7F][\u0E00-\u0E7F.]*)/;

/** เบราว์เซอร์ไม่รู้จัก accessibilityHint จึงชี้ไปที่ข้อความอธิบายที่มองเห็นแทน ในมือถือไม่มีผล */
export const describedBy = (id: string | undefined): object => ({ 'aria-describedby': id });

export function Text({
  kind = 'body', tone = 'text', weight, align, size, line, number, heading, level = kind === 'title' ? 1 : 2, style, children, accessibilityLabel, ...rest
}: TextProps) {
  const c = useColors();
  const t = type[kind];
  const text = typeof children === 'string' ? glue(children) : children;
  const isNumber = number || t.font === 'number';
  return (
    <NativeText
      {...rest}
      accessibilityRole={heading ? 'header' : undefined}
      {...(heading ? { 'aria-level': level } : null)}
      // ตัวกันตัดคำไม่ควรทำให้โปรแกรมอ่านหน้าจอสะกดผิด
      accessibilityLabel={accessibilityLabel ?? (typeof text === 'string' && text.includes(JOINER) ? (children as string) : undefined)}
      maxFontSizeMultiplier={t.size >= 40 ? 1.3 : 2}
      style={[
        {
          color: c[tone],
          fontFamily: fonts[isNumber ? 'number' : 'text'][weight ?? (t.weight as Weight)],
          fontSize: size ?? t.size,
          lineHeight: line ?? (size ? Math.round(size * 1.3) : t.line),
          textAlign: align,
          fontVariant: isNumber ? ['tabular-nums'] : undefined,
        },
        style,
      ]}
    >
      {isNumber && typeof text === 'string' && THAI_RUN.test(text)
        ? text.split(THAI_RUN).map((part, i) => (i % 2 ? <NativeText key={i} style={{ fontFamily: fonts.text[weight ?? (t.weight as Weight)] }}>{part}</NativeText> : part))
        : text}
    </NativeText>
  );
}
