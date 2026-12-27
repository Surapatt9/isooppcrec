// ปุ่มเพิ่มลดที่หยุดเมื่อถึงขอบ ปุ่มที่กดไม่ได้จะจางลงและบอกโปรแกรมอ่านหน้าจอด้วย
import { Pressable, View } from 'react-native';

import { useT } from '@/i18n';
import { Icon } from './Icon';
import { Text } from './Text';
import { useColors } from './theme';
import { radius, touch } from './tokens';

interface StepperProps {
  /** ชื่อของค่า ใช้อ่านเป็น "เพิ่มเวลาเข้านอน" */
  what: string;
  value: number;
  min: number;
  max: number;
  step: number;
  show: (value: number) => string;
  onChange: (value: number) => void;
}

export function Stepper({ what, value, min, max, step, show, onChange }: StepperProps) {
  const c = useColors();
  const t = useT();
  const side = (up: boolean) => {
    const next = Math.min(max, Math.max(min, value + (up ? step : -step)));
    const atEdge = next === value;
    return (
      <Pressable
        onPress={() => onChange(next)}
        disabled={atEdge}
        accessibilityRole="button"
        accessibilityLabel={t(up ? 'common.increase' : 'common.decrease', { what })}
        aria-disabled={atEdge}
        hitSlop={2}
        style={({ pressed }) => ({
          width: touch.min, height: touch.min, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center',
          backgroundColor: c.surface3, opacity: atEdge ? 0.35 : pressed ? 0.72 : 1,
        })}
      >
        <Icon name={up ? 'plus' : 'minus'} size={20} />
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {side(false)}
      <Text kind="valueSmall" align="center" accessibilityLiveRegion="polite" accessibilityLabel={`${what} ${show(value)}`} style={{ minWidth: 96 }}>{show(value)}</Text>
      {side(true)}
    </View>
  );
}

/** ชื่ออยู่ซ้าย ปุ่มอยู่ขวา ใช้ในแบบฟอร์มและการตั้งค่า */
export function StepperRow({ sub, ...stepper }: StepperProps & { sub?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, minHeight: 56 }}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 88 }}>
        <Text kind="label">{stepper.what}</Text>
        {sub ? <Text kind="caption" tone="text2">{sub}</Text> : null}
      </View>
      <Stepper {...stepper} />
    </View>
  );
}
