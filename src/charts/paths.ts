// คณิตศาสตร์ของกราฟ คืนเส้นทางแบบ SVG ให้ Skia วาด ไม่มีข้อมูลสุขภาพในไฟล์นี้
const f = (n: number) => n.toFixed(1);

export interface Scale {
  lo: number;
  hi: number;
  ticks: number[];
}

/** ช่วงและเส้นอ้างอิงที่เป็นเลขลงตัว 3–5 เส้น */
export function niceScale(min: number, max: number, fromZero = false): Scale {
  const low = fromZero ? 0 : min;
  const span = Math.max(max - low, Math.abs(max) * 0.04, 1e-6);
  const rough = span / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  // ขั้นละ 2.5 ใช้ได้เมื่อออกมาเป็นจำนวนเต็ม ไม่เช่นนั้นป้ายจะถูกปัดเป็น 3, 5, 8 ทั้งที่เส้นห่างเท่ากัน
  const step = ([1, 2, ...(power >= 10 ? [2.5] : []), 5, 10].find((m) => m * power >= rough) ?? 10) * power;
  const lo = fromZero ? 0 : Math.floor(low / step) * step;
  let hi = Math.ceil(max / step) * step;
  if (hi <= lo) hi = lo + step;
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => Number((lo + i * step).toFixed(6)));
  return { lo, hi, ticks };
}

export const yOf = (value: number, { lo, hi }: Scale, height: number): number => height - ((Math.min(hi, Math.max(lo, value)) - lo) / (hi - lo)) * height;

export const gridPath = (scale: Scale, width: number, height: number): string =>
  scale.ticks.map((t) => `M0 ${f(yOf(t, scale, height))}H${f(width)}`).join('');

/** เส้นขาดเมื่อห่างกันเกิน breakAfter ช่วงที่ไม่มีข้อมูลจึงว่าง ไม่ถูกลากเชื่อม */
export function linePath(points: readonly { x: number; y: number; at: number }[], breakAfter: number): string {
  return points
    .map((p, i) => {
      const before = points[i - 1];
      return `${before && p.at - before.at <= breakAfter ? 'L' : 'M'}${f(p.x)} ${f(p.y)}`;
    })
    .join('');
}

export function barSlot(count: number, width: number): { slot: number; bar: number } {
  const slot = width / Math.max(1, count);
  return { slot, bar: Math.min(24, Math.max(2, slot - (slot > 12 ? 6 : slot > 6 ? 2 : 1))) };
}

/** แท่งหัวมนตั้งบนเส้นฐาน */
export function barPath(x: number, top: number, bar: number, height: number): string {
  const r = Math.min(4, bar / 2, height - top);
  return `M${f(x)} ${f(height)}V${f(top + r)}Q${f(x)} ${f(top)} ${f(x + r)} ${f(top)}H${f(x + bar - r)}Q${f(x + bar)} ${f(top)} ${f(x + bar)} ${f(top + r)}V${f(height)}Z`;
}

/** ส่วนโค้งของวงคะแนน เปิดช่องไว้ด้านล่าง */
export function arcPath(size: number, stroke: number, start: number, sweep: number): string {
  const r = (size - stroke) / 2;
  const at = (degree: number) => {
    const a = (degree * Math.PI) / 180;
    return `${f(size / 2 + r * Math.cos(a))} ${f(size / 2 + r * Math.sin(a))}`;
  };
  return `M${at(start)}A${f(r)} ${f(r)} 0 ${sweep > 180 ? 1 : 0} 1 ${at(start + sweep)}`;
}
