// ไฟล์ PDF สรุปค่าที่มีจริงของช่วงที่เลือก พร้อมกราฟ หน่วย และที่มา สร้างในมือถือ ไม่ดึงอะไรจากอินเทอร์เน็ต
import { METHOD_NAMES } from '../analytics/hrv';
import { addDataRequest } from '../db/consents';
import { readRecords } from '../db/healthRecords';
import { database } from '../db/open';
import { summarizeDays, type DaySummary } from '../engine/dailySummary';
import { mealGroup, type DataType, type Details, type HealthRecord } from '../engine/record';
import { sourceKey } from '../engine/sourcePriority';
import { dayRange, localDay, minutesBetween, phoneTimezone } from '../engine/time';
import { currentDisplay, currentFormat, t } from '../i18n';
import type { ExportChoice } from './exportCsv';
import { htmlToPdf } from './pdfFile';
import { exportName, type MadeFile } from './share';

export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** เส้นขาดในวันที่ไม่มีข้อมูล ไม่ลากข้าม */
export function chartSvg(days: readonly DaySummary[]): string {
  if (days.length < 2) return '';
  const all = dayRange(days[0]!.day, days.at(-1)!.day);
  const byDay = new Map(days.map((d) => [d.day, d.value]));
  const low = Math.min(...days.map((d) => d.value));
  const high = Math.max(...days.map((d) => d.value));
  const [w, h, pad] = [640, 110, 8];
  const x = (i: number) => pad + (i * (w - 2 * pad)) / (all.length - 1);
  const y = (v: number) => (high === low ? h / 2 : h - pad - ((v - low) * (h - 2 * pad)) / (high - low));
  let path = '';
  let dots = '';
  let open = false;
  all.forEach((day, i) => {
    const value = byDay.get(day);
    if (value === undefined) return void (open = false);
    path += `${open ? 'L' : 'M'}${x(i).toFixed(1)} ${y(value).toFixed(1)}`;
    open = true;
    if (all.length <= 60) dots += `<circle cx="${x(i).toFixed(1)}" cy="${y(value).toFixed(1)}" r="2.5"/>`;
  });
  return `<svg viewBox="0 0 ${w} ${h}" role="img"><path d="M0 ${h - 0.5}H${w}" stroke="#D3DADE"/><path d="${path}" fill="none" stroke="#0B0D0E" stroke-width="1.8" stroke-linejoin="round"/>${dots}</svg>`;
}

const table = (head: string[], rows: string[][]): string =>
  `<table><thead><tr>${head.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;

const originName = (r: Pick<HealthRecord, 'origin' | 'sourcePlatform'>): string =>
  r.sourcePlatform === 'apple_health' || r.sourcePlatform === 'health_connect' ? t(`origin.${r.sourcePlatform}`) : t(`originFull.${r.origin}`);

/** ชนิดที่ค่าหลักไม่ใช่ตัวเลขเดียว แสดงเป็นรายการ */
function entries(records: readonly HealthRecord[]): string {
  const f = currentFormat();
  const rows = records.slice(0, 60).map((r) => {
    const at = `${f.day(localDay(r.measuredAt, r.timezone), 'medium')} ${f.time(r.measuredAt, r.timezone)}`;
    if (r.dataType === 'blood_pressure') {
      const d = r.details as Details['blood_pressure_records'];
      return [at, `${d.systolic}/${d.diastolic} mmHg`, originName(r)];
    }
    if (r.dataType === 'workout') {
      const d = r.details as Details['workout_records'];
      return [at, `${d.sport in SPORT ? t(`sport.${d.sport as keyof typeof SPORT}`) : d.sport} ${f.duration(d.duration_seconds / 60)}`, originName(r)];
    }
    const minutes = r.value ?? (r.measuredEndAt ? minutesBetween(r.measuredAt, r.measuredEndAt) : null);
    return [at, minutes === null ? '–' : f.duration(minutes), originName(r)];
  });
  return table([t('csv.start'), t('csv.value'), t('csv.origin')], rows);
}
const SPORT = { walking: 1, running: 1, cycling: 1, swimming: 1, strength: 1, yoga: 1, badminton: 1, football: 1, other: 1 };
const AS_LIST = new Set<DataType>(['blood_pressure', 'workout', 'sleep_session', 'ecg']);

function section(dataType: DataType, records: readonly HealthRecord[]): string {
  const title = `<h2>${escapeHtml(t(`type.${dataType}`))}</h2>`;
  if (AS_LIST.has(dataType)) return title + entries(records);
  const f = currentFormat();
  // แต่ละแหล่ง แต่ละวิธีวัด และน้ำตาลก่อนกับหลังอาหารแยกตาราง ไม่เฉลี่ยรวมกัน
  const meal = (r: HealthRecord) => mealGroup((r.details as Details['blood_glucose_records']).meal_context);
  const groups = new Map<string, HealthRecord[]>();
  for (const r of records) {
    if (r.value === null) continue;
    const c = f.convert(dataType, r.value, r.unit);
    const key = dataType === 'blood_glucose' ? `${sourceKey(r)}|${meal(r)}` : sourceKey(r);
    groups.set(key, [...(groups.get(key) ?? []), { ...r, value: c.value, unit: c.unit }]);
  }
  return [...groups.values()]
    .map((group) => {
      const days = summarizeDays(group);
      if (!days.length) return '';
      const digits = f.convert(dataType, group[0]!.value!, group[0]!.unit).digits;
      const show = (n: number) => `${f.number(n, digits)} ${f.unitName(group[0]!.unit)}`;
      const values = days.map((d) => d.value);
      const method = dataType === 'hrv' ? `<p>${escapeHtml(t('pdf.hrvMethod', { method: METHOD_NAMES[(group[0]!.details as Details['hrv_records']).method] }))}</p>` : '';
      const when = dataType === 'blood_glucose' ? `<p>${escapeHtml(t(`glucose.group.${meal(group[0]!)}`))}</p>` : '';
      return `${title}<p>${escapeHtml(originName(group[0]!))}</p>${method}${when}${chartSvg(days)}${table(
        [t('common.average'), t('common.lowest'), t('common.highest'), t('pdf.latest'), t('pdf.count')],
        [[
          show(values.reduce((a, b) => a + b, 0) / values.length), show(Math.min(...days.map((d) => d.min))), show(Math.max(...days.map((d) => d.max))),
          `${show(days.at(-1)!.value)} (${f.day(days.at(-1)!.day)})`, String(days.reduce((n, d) => n + d.count, 0)),
        ]],
      )}`;
    })
    .join('');
}

const STYLE = `@page{margin:18mm}body{font-family:"Noto Sans Thai",Thonburi,"Sukhumvit Set",sans-serif;color:#0B0D0E;font-size:12px;line-height:1.6}
h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:24px 0 4px}p{margin:0 0 6px;color:#475056}svg{width:100%;height:auto;margin:6px 0}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th{text-align:left;font-weight:500;color:#59636A}th,td{padding:5px 8px 5px 0;border-bottom:1px solid #D3DADE;vertical-align:top}
tr{break-inside:avoid}footer{margin-top:28px;padding-top:10px;border-top:1px solid #0B0D0E}`;

export async function pdfHtml(choice: Omit<ExportChoice, 'label'>): Promise<string> {
  const db = await database();
  const f = currentFormat();
  const records = await readRecords(db, { ...choice, order: 'asc', onlyValid: true });
  const byType = new Map<DataType, HealthRecord[]>();
  for (const r of records) byType.set(r.dataType, [...(byType.get(r.dataType) ?? []), r]);
  const first = records[0];
  const last = records.at(-1);
  const zone = phoneTimezone();
  const from = choice.from ? localDay(choice.from, zone) : first && localDay(first.measuredAt, first.timezone);
  const to = choice.to ? localDay(Date.parse(choice.to) - 1, zone) : last && localDay(last.measuredAt, last.timezone);
  const now = localDay(Date.now(), zone);
  const body = [...byType].map(([type, list]) => section(type, list)).join('') || `<p>${escapeHtml(t('pdf.empty'))}</p>`;
  return `<!DOCTYPE html><html lang="${currentDisplay().language}"><head><meta charset="utf-8"><style>${STYLE}</style></head><body>
<h1>${escapeHtml(t('pdf.title'))}</h1>
${from && to ? `<p>${escapeHtml(t('pdf.period', { from: f.day(from, 'medium'), to: f.day(to, 'medium') }))}</p>` : ''}
<p>${escapeHtml(t('pdf.made', { when: `${f.day(now, 'medium')} ${f.time(Date.now())}` }))}</p>
${body}<footer><p>${escapeHtml(t('pdf.chart'))}</p><p>${escapeHtml(t('pdf.note'))}</p><p>${escapeHtml(t('pdf.private'))}</p></footer></body></html>`;
}

export async function exportPdf({ label, ...choice }: ExportChoice): Promise<MadeFile> {
  const file = await htmlToPdf(exportName(label, 'pdf'), await pdfHtml(choice));
  await addDataRequest(await database(), 'export', { types: [...choice.types], from: choice.from ?? null, to: choice.to ?? null });
  return file;
}
