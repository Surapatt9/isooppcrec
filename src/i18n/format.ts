// รูปแบบวันที่ เวลา ตัวเลข และหน่วยที่ผู้ใช้เห็น ค่าที่เก็บไว้ไม่เปลี่ยน
// เขียนชื่อเดือนเองเพราะ Intl ของแต่ละมือถือให้ตัวย่อภาษาไทยและปี พ.ศ. ไม่เหมือนกัน
import type { Display } from '../db/profile';
import { glucoseIn } from '../engine/normalize';
import type { DataType } from '../engine/record';
import { addDays, daysBetween, localDay, phoneTimezone, weekday, zonedParts, type IsoUtc, type LocalDay } from '../engine/time';
import type { Translate } from './index';

const NAMES = {
  th: {
    short: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],
    long: ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'],
    days: ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'],
    longDays: ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'],
  },
  en: {
    short: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    long: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    longDays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  },
} as const;

/** จำนวนตำแหน่งทศนิยมของแต่ละชนิด นอกนั้นเป็นจำนวนเต็ม */
const DIGITS: Partial<Record<DataType, number>> = {
  weight: 1, body_fat: 1, bmi: 1, muscle_mass: 1, fat_mass: 1, lean_mass: 1, skin_temperature: 1, body_temperature: 1, distance: 1,
};

export interface Shown {
  value: string;
  unit: string;
}

export type DayStyle = 'short' | 'medium' | 'weekday' | 'long';
export type Format = ReturnType<typeof makeFormat>;

const two = (n: number) => String(n).padStart(2, '0');

export function makeFormat(display: Display, t: Translate) {
  const names = NAMES[display.language];
  const yearOf = (year: number) => (display.calendar === 'buddhist' ? year + 543 : year);

  const number = (n: number, digits = 0): string => {
    const [whole, rest] = Math.abs(n).toFixed(digits).split('.') as [string, string?];
    const sign = n < 0 && Number(n.toFixed(digits)) !== 0 ? '−' : '';
    return sign + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (rest ? `.${rest}` : '');
  };

  /** short 26 ธ.ค. · medium 26 ธ.ค. 2569 · weekday ส. 26 ธ.ค. · long วันเสาร์ที่ 26 ธันวาคม 2569 */
  const day = (d: LocalDay, style: DayStyle = 'short'): string => {
    const [year, month, date] = d.split('-').map(Number) as [number, number, number];
    const m = month - 1;
    if (style === 'long') {
      return display.language === 'th'
        ? `วัน${names.longDays[weekday(d)]}ที่ ${date} ${names.long[m]} ${yearOf(year)}`
        : `${names.longDays[weekday(d)]} ${date} ${names.long[m]} ${yearOf(year)}`;
    }
    const base = `${date} ${names.short[m]}`;
    return style === 'medium' ? `${base} ${yearOf(year)}` : style === 'weekday' ? `${names.days[weekday(d)]} ${base}` : base;
  };

  const month = (d: LocalDay, withYear = true): string => {
    const [year, m] = d.split('-').map(Number) as [number, number];
    return withYear ? `${names.short[m - 1]} ${yearOf(year)}` : names.short[m - 1]!;
  };

  const time = (utc: IsoUtc | number, timezone = phoneTimezone()): string => {
    const p = zonedParts(utc, timezone);
    return `${two(p.hour)}:${two(p.minute)}`;
  };

  /** วันนี้บอกแค่เวลา เมื่อวานและวันอื่นบอกวันด้วย เพื่อไม่ให้ค่าเก่าดูเหมือนค่าใหม่ */
  const when = (utc: IsoUtc, timezone = phoneTimezone(), now = Date.now()): string => {
    const today = localDay(now, phoneTimezone());
    const d = localDay(utc, timezone);
    if (d === today) return time(utc, timezone);
    if (d === addDays(today, -1)) return `${t('common.yesterday')} ${time(utc, timezone)}`;
    return `${day(d, d.slice(0, 4) === today.slice(0, 4) ? 'short' : 'medium')} ${time(utc, timezone)}`;
  };

  const nameOfDay = (d: LocalDay, now = Date.now()): string => {
    const today = localDay(now, phoneTimezone());
    if (d === today) return t('common.today');
    return daysBetween(d, today) === 1 ? t('common.yesterday') : day(d, 'weekday');
  };

  /** วันของค่านั้นตามเขตเวลาที่วัด แบบมีปี */
  const dayOf = (r: { measuredAt: IsoUtc; timezone: string }): string => day(localDay(r.measuredAt, r.timezone), 'medium');

  /** 7:05 */
  const clockLength = (minutes: number): string => `${Math.floor(Math.round(minutes) / 60)}:${two(Math.round(minutes) % 60)}`;
  /** 7 ชม. 5 นาที */
  const duration = (minutes: number): string => {
    const whole = Math.round(minutes);
    const h = Math.floor(whole / 60);
    const m = whole % 60;
    return [h ? `${h} ${t('unit.hour')}` : '', m || !h ? `${m} ${t('unit.min')}` : ''].filter(Boolean).join(' ');
  };

  /** แปลงเป็นหน่วยที่ผู้ใช้เลือก พร้อมชื่อหน่วย */
  const convert = (dataType: DataType, value: number, unit: string): { value: number; unit: string; digits: number } => {
    const digits = DIGITS[dataType] ?? 0;
    if (dataType === 'blood_glucose') {
      return { value: glucoseIn(value, unit, display.glucose), unit: display.glucose, digits: display.glucose === 'mmol/L' ? 1 : 0 };
    }
    if (unit === 'kg' && display.weight === 'lb') return { value: value / 0.45359237, unit: 'lb', digits };
    if (unit === 'm') return { value: value / (display.distance === 'mi' ? 1609.344 : 1000), unit: display.distance, digits: 1 };
    if (unit === '°C' && display.temperature === '°F') return { value: (value * 9) / 5 + 32, unit: '°F', digits };
    return { value, unit, digits };
  };

  const unitName = (unit: string): string => t(`unit.${unit}` as Parameters<Translate>[0]);

  const value = (dataType: DataType, amount: number, unit: string): Shown => {
    const c = convert(dataType, amount, unit);
    return { value: number(c.value, c.digits), unit: unitName(c.unit) };
  };

  return { number, day, month, time, when, nameOfDay, dayOf, clockLength, duration, convert, unitName, value, yearOf };
}
