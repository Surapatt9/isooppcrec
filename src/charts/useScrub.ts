// แตะหรือลากบนกราฟเพื่ออ่านค่าแต่ละจุด ผู้ใช้โปรแกรมอ่านหน้าจอปัดขึ้นลงเพื่อเลื่อนทีละจุดได้
import { usePanGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import type { AccessibilityActionEvent } from 'react-native';

import { useT } from '@/i18n';

interface ScrubOptions {
  label: string;
  /** ตำแหน่งแนวนอนของแต่ละจุด */
  xs: readonly number[];
  selected: number | null;
  onSelect: (index: number) => void;
  describe: (index: number) => string;
}

export function nearest(xs: readonly number[], x: number): number | null {
  let best: number | null = null;
  xs.forEach((at, i) => {
    if (best === null || Math.abs(at - x) < Math.abs(xs[best]! - x)) best = i;
  });
  return best;
}

export function useScrub({ label, xs, selected, onSelect, describe }: ScrubOptions) {
  const t = useT();
  const pick = (x: number) => {
    const index = nearest(xs, x);
    if (index !== null && index !== selected) onSelect(index);
  };
  // เลื่อนหน้าขึ้นลงบนกราฟยังทำได้ เพราะเริ่มอ่านค่าเมื่อนิ้วเคลื่อนด้านข้างเท่านั้น
  const pan = usePanGesture({ activeOffsetX: [-8, 8], failOffsetY: [-12, 12], runOnJS: true, onActivate: (e) => pick(e.x), onUpdate: (e) => pick(e.x) });
  const tap = useTapGesture({ runOnJS: true, onActivate: (e) => pick(e.x) });
  const gesture = useSimultaneousGestures(pan, tap);

  const move = (by: number) => {
    if (!xs.length) return;
    onSelect(Math.min(xs.length - 1, Math.max(0, (selected ?? (by > 0 ? -1 : xs.length)) + by)));
  };
  return {
    gesture,
    accessibility: {
      accessible: true,
      accessibilityRole: 'adjustable' as const,
      accessibilityLabel: label,
      accessibilityValue: { text: selected === null || !xs.length ? t('chart.points', { n: xs.length }) : describe(selected) },
      accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
      onAccessibilityAction: (e: AccessibilityActionEvent) => move(e.nativeEvent.actionName === 'increment' ? 1 : -1),
    },
  };
}
