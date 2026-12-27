// กราฟแท่ง วันที่ไม่มีข้อมูลไม่มีแท่ง จึงไม่เหมือนวันที่ได้ศูนย์
import { useColors } from '@/ui/theme';
import type { Tone } from '@/ui/tokens';
import { Group, Path } from './draw';
import { Frame, type Tick } from './Frame';
import { barPath, barSlot, niceScale, yOf } from './paths';

interface BarChartProps {
  label: string;
  bars: readonly { value: number | null; label: string }[];
  /** ป้ายใต้แกน ไม่ระบุจะเลือกให้ไม่เกิน 5 ป้าย */
  ticks?: readonly Tick[];
  /** เส้นเป้าหมาย */
  goal?: number;
  showY: (value: number) => string;
  describe: (index: number) => string;
  selected: number | null;
  onSelect: (index: number) => void;
  tone?: Tone;
  height?: number;
}

export function BarChart({ label, bars, ticks, goal, showY, describe, selected, onSelect, tone = 'activity', height }: BarChartProps) {
  const c = useColors();
  const scale = niceScale(0, Math.max(1, goal ?? 0, ...bars.map((b) => b.value ?? 0)), true);
  const middle = (i: number) => (i + 0.5) / bars.length;
  const every = Math.max(1, Math.ceil(bars.length / (bars.length <= 7 ? 7 : 5)));
  const marks = ticks ?? bars.flatMap((b, i) => (i % every === 0 ? [{ at: middle(i), label: b.label }] : []));
  return (
    <Frame label={label} height={height} scale={scale} showY={showY} ticks={marks} stops={bars.map((_, i) => middle(i))} selected={selected} onSelect={onSelect} describe={describe}>
      {(w, h) => {
        const { slot, bar } = barSlot(bars.length, w);
        return (
          <Group>
            {bars.map((b, i) =>
              b.value === null || b.value <= 0 ? null : (
                <Path key={i} path={barPath(slot * i + (slot - bar) / 2, Math.min(h - 1, yOf(b.value, scale, h)), bar, h)} color={c[tone]} opacity={selected === null || selected === i ? 1 : 0.45} />
              ),
            )}
            {goal ? <Path path={dashes(yOf(goal, scale, h), w)} style="stroke" strokeWidth={1.5} color={c.text2} /> : null}
          </Group>
        );
      }}
    </Frame>
  );
}

function dashes(y: number, width: number): string {
  let path = '';
  for (let x = 0; x < width; x += 7) path += `M${x} ${y.toFixed(1)}h3`;
  return path;
}
