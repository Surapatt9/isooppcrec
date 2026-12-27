// วงคะแนน 300 องศา เปิดช่องด้านล่าง ไม่มีข้อมูลจะเป็นขีดและวงจาง ไม่ใช่เลข 0
import { Pressable, View } from 'react-native';

import { useT } from '@/i18n';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';
import { ring, type Tone } from '@/ui/tokens';
import { Arc, Canvas, Path } from './draw';
import { arcPath } from './paths';

export interface ScoreRingProps {
  size: number;
  stroke: number;
  /** 0–100 หรือ null เมื่อไม่มีข้อมูล */
  value: number | null;
  tone: Tone;
  /** ขนาดตัวเลขกลางวง */
  number: number;
  /** ข้อความกลางวง ไม่ระบุใช้ค่า value */
  center?: string;
  unit?: string;
  /** ค่ารอง วงใหญ่อยู่ใต้ตัวเลข วงเล็กอยู่ใต้ชื่อเพราะข้างในแคบเกินไป */
  under?: string;
  label: string;
  /** แสดงชื่อใต้ช่องเปิดของวง */
  showLabel?: boolean;
  onPress?: () => void;
}

export function ScoreRing({ size, stroke, value, tone, number, center, unit, under, label, showLabel = true, onPress }: ScoreRingProps) {
  const c = useColors();
  const t = useT();
  const share = Math.min(1, Math.max(0, (value ?? 0) / 100));
  const big = size > 120;
  const path = arcPath(size, stroke, ring.start, ring.sweep);
  const color = value === null ? c.text3 : c[tone];
  const shown = center ?? (value === null ? '–' : String(Math.round(value)));
  const spoken = [label, value === null ? t('common.noData') : `${shown}${unit ?? ''}`, under].filter(Boolean).join(' ');
  const inside = big || !showLabel;
  const drop = big ? 6 : inside || !under ? 15 : 33;
  const body = (
    <View style={{ width: size, height: size, marginBottom: showLabel ? drop : 0 }}>
      <Canvas style={{ width: size, height: size }}>
        <Path path={path} style="stroke" strokeWidth={stroke} strokeCap="round" color={color} opacity={ring.trackOpacity} />
        {share > 0 ? <Arc path={path} share={share} strokeWidth={stroke} color={color} /> : null}
      </Canvas>
      <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
          <Text kind="display" size={number} line={Math.round(number * 1.08)} tone={value === null ? 'text3' : 'text'}>{shown}</Text>
          {unit && value !== null ? <Text kind="display" size={Math.round(number / 2)} line={Math.round(number * 0.7)} tone="text2">{unit}</Text> : null}
        </View>
        {under && inside ? <Text kind="caption" size={big ? 15 : 13} line={18} tone="text2" align="center">{under}</Text> : null}
      </View>
      {showLabel ? (
        <View style={{ position: 'absolute', left: -12, right: -12, bottom: -drop }}>
          <Text kind="caption" weight={500} size={big ? 15 : 13} line={20} align="center">{label}</Text>
          {under && !inside ? <Text kind="caption" line={18} tone="text2" align="center">{under}</Text> : null}
        </View>
      ) : null}
    </View>
  );
  if (!onPress) return <View accessible accessibilityLabel={spoken}>{body}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={spoken} style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}>{body}</Pressable>;
}
