// กราฟเส้นและจุด พร้อมช่วงปกติ เว้นว่างช่วงที่ไม่มีข้อมูล
import { useColors } from '@/ui/theme';
import type { Tone } from '@/ui/tokens';
import { Circle, Group, Path, Rect } from './draw';
import { Frame, type Tick } from './Frame';
import { linePath, niceScale, yOf } from './paths';

export interface TrendPoint {
  /** เวลาเป็นมิลลิวินาที หรือเลขวัน ใช้หน่วยเดียวกับ from และ to */
  at: number;
  value: number;
  /** จุดกลวง ใช้แยกสองกลุ่มโดยไม่พึ่งสีอย่างเดียว เช่น ก่อนกับหลังอาหาร */
  hollow?: boolean;
  tone?: Tone;
}

interface TrendChartProps {
  label: string;
  points: readonly TrendPoint[];
  from: number;
  to: number;
  ticks: readonly { at: number; label: string }[];
  showY: (value: number) => string;
  describe: (index: number) => string;
  selected: number | null;
  onSelect: (index: number) => void;
  tone?: Tone;
  /** ช่วงปกติของผู้ใช้เอง */
  band?: readonly [number, number];
  /** null คือไม่ลากเส้น มีแต่จุด */
  breakAfter: number | null;
  height?: number;
}

/** จุดชิดกันกว่านี้จะทับกันจนอ่านไม่ออก เหลือแต่เส้น */
const DOT_ROOM = 7;

export function TrendChart({ label, points, from, to, ticks, showY, describe, selected, onSelect, tone = 'text', band, breakAfter, height }: TrendChartProps) {
  const c = useColors();
  const share = (at: number) => (to === from ? 0.5 : (at - from) / (to - from));
  const values = [...points.map((p) => p.value), ...(band ?? [])];
  const scale = niceScale(values.length ? Math.min(...values) : 0, values.length ? Math.max(...values) : 1);
  const marks: Tick[] = ticks.map((t) => ({ at: share(t.at), label: t.label }));
  return (
    <Frame label={label} height={height} scale={scale} showY={showY} ticks={marks} stops={points.map((p) => share(p.at))} selected={selected} onSelect={onSelect} describe={describe}>
      {(w, h) => {
        const placed = points.map((p) => ({ ...p, x: share(p.at) * w, y: yOf(p.value, scale, h) }));
        const crowded = breakAfter !== null && placed.length > 1 && (placed.at(-1)!.x - placed[0]!.x) / (placed.length - 1) < DOT_ROOM;
        return (
          <Group>
            {band ? <Rect x={0} y={yOf(band[1], scale, h)} width={w} height={Math.max(1, yOf(band[0], scale, h) - yOf(band[1], scale, h))} color={c.surface2} /> : null}
            {breakAfter === null ? null : (
              <Path path={linePath(placed, breakAfter)} style="stroke" strokeWidth={2} strokeCap="round" strokeJoin="round" color={c[tone]} />
            )}
            {placed.map((p, i) => {
              const on = i === selected;
              if (!on && crowded) return null;
              const r = on ? 6 : 4;
              return (
                <Group key={`${p.at}-${i}`}>
                  <Circle cx={p.x} cy={p.y} r={r + 2} color={c.bg} />
                  <Circle cx={p.x} cy={p.y} r={r} color={c[p.tone ?? tone]} />
                  {p.hollow ? <Circle cx={p.x} cy={p.y} r={r - 2} color={c.bg} /> : null}
                </Group>
              );
            })}
          </Group>
        );
      }}
    </Frame>
  );
}
