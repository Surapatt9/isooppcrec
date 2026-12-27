// เวลาทุกจุดในแอปเก็บเป็น UTC รูปแบบเดียว (2026-12-26T11:40:00.000Z) แล้วแปลงเป็นเวลาท้องถิ่นตอนแสดงผล
// เครื่องวัดหลายชนิดส่งเวลามาโดยไม่บอกเขตเวลา จึงต้องแปลงจากเวลาตามนาฬิกาเครื่องได้ด้วย

export type IsoUtc = string;
/** วันที่ตามปฏิทินท้องถิ่น เช่น 2026-12-26 */
export type LocalDay = string;
/** เวลาตามนาฬิกาเครื่องโดยไม่มีเขตเวลา เช่น 2026-12-26T18:40:00 */
export type LocalDateTime = string;

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const MINUTE = 60_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timezone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timezone, formatter);
  }
  return formatter;
}

export function isTimezone(name: string): boolean {
  if (!name) return false;
  try {
    formatterFor(name);
    return true;
  } catch {
    return false;
  }
}

export function phoneTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Bangkok';
}

export function toUtc(date: Date | number): IsoUtc {
  return new Date(date).toISOString();
}

export function zonedParts(utc: IsoUtc | number, timezone: string): ZonedParts {
  const parts = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0 };
  for (const { type, value } of formatterFor(timezone).formatToParts(new Date(utc))) {
    if (type in parts) parts[type as keyof ZonedParts] = Number(value);
  }
  // Android บางรุ่นคืนเที่ยงคืนเป็น 24
  if (parts.hour === 24) parts.hour = 0;
  return parts;
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

export function localDay(utc: IsoUtc | number, timezone: string): LocalDay {
  const p = zonedParts(utc, timezone);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`;
}

export function localDateTime(utc: IsoUtc | number, timezone: string): LocalDateTime {
  const p = zonedParts(utc, timezone);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
}

/** นาทีนับจากเที่ยงคืนของวันนั้นตามเวลาท้องถิ่น */
export function minuteOfDay(utc: IsoUtc | number, timezone: string): number {
  const p = zonedParts(utc, timezone);
  return p.hour * 60 + p.minute;
}

function offsetAt(ms: number, timezone: string): number {
  const p = zonedParts(ms, timezone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

export interface LocalConversion {
  utc: IsoUtc;
  /** เวลานี้เกิดสองครั้งหรือไม่เคยเกิด เพราะประเทศนั้นปรับนาฬิกา */
  ambiguous: boolean;
}

/** แปลงเวลาตามนาฬิกาเครื่องเป็น UTC คืน null ถ้าเวลาไม่ถูกต้อง */
export function localToUtc(local: LocalDateTime, timezone: string): LocalConversion | null {
  const m = LOCAL.exec(local);
  if (!m || !isTimezone(timezone)) return null;
  const [year, month, day, hour, minute, second] = m.slice(1).map((x) => Number(x ?? 0)) as [
    number, number, number, number, number, number,
  ];
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return null;
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  const check = new Date(wall);
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;

  // ลองระยะห่างจาก UTC ทั้งก่อนและหลังเวลานั้นหนึ่งวัน จึงเห็นการปรับนาฬิกาที่อาจอยู่ระหว่างกลาง
  const offsets = new Set([offsetAt(wall - 24 * 60 * MINUTE, timezone), offsetAt(wall + 24 * 60 * MINUTE, timezone)]);
  const matches = [...offsets]
    .map((offset) => wall - offset)
    .filter((ms) => offsetAt(ms, timezone) === wall - ms)
    .sort((a, b) => a - b);
  if (matches.length === 1) return { utc: toUtc(matches[0]!), ambiguous: false };
  if (matches.length > 1) return { utc: toUtc(matches[0]!), ambiguous: true };
  return { utc: toUtc(wall - Math.min(...offsets)), ambiguous: true };
}

export function addDays(day: LocalDay, count: number): LocalDay {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(from: LocalDay, to: LocalDay): number {
  return Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86_400_000);
}

/** วันทั้งหมดในช่วง รวมวันแรกและวันสุดท้าย */
export function dayRange(from: LocalDay, to: LocalDay): LocalDay[] {
  const length = daysBetween(from, to) + 1;
  return length <= 0 ? [] : Array.from({ length }, (_, i) => addDays(from, i));
}

/** เวลาเริ่มและจบ (ไม่รวม) ของวันหนึ่งวันในเขตเวลานั้น */
export function dayBounds(day: LocalDay, timezone: string): { start: IsoUtc; end: IsoUtc } {
  const at = (d: LocalDay) => localToUtc(`${d}T00:00:00`, timezone)!.utc;
  return { start: at(day), end: at(addDays(day, 1)) };
}

/** คืนที่ตื่นในวันนั้น นับจาก 18:00 ของวันก่อนถึง 18:00 ของวันนั้น */
export function nightBounds(day: LocalDay, timezone: string): { start: IsoUtc; end: IsoUtc } {
  const at = (d: LocalDay) => localToUtc(`${d}T18:00:00`, timezone)!.utc;
  return { start: at(addDays(day, -1)), end: at(day) };
}

export function minutesBetween(start: IsoUtc, end: IsoUtc): number {
  return (Date.parse(end) - Date.parse(start)) / MINUTE;
}

/** 0 = อาทิตย์ */
export function weekday(day: LocalDay): number {
  return new Date(`${day}T00:00:00.000Z`).getUTCDay();
}
