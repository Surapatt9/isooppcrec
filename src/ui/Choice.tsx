// ตัวเลือกแบบแถบ ชิป และสวิตช์
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { Icon } from './Icon';
import { Text } from './Text';
import { useColors, useOnSheet } from './theme';
import { layout, motion, radius, touch } from './tokens';

export interface Option<T> {
  value: T;
  label: string;
}

interface PickOne<T> {
  /** อ่านให้ผู้ใช้โปรแกรมอ่านหน้าจอฟังก่อนรายการตัวเลือก */
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** 2–5 ตัวเลือกที่เห็นครบในแถวเดียว */
export function Segmented<T extends string | number>({ label, options, value, onChange }: PickOne<T>) {
  const c = useColors();
  const onSheet = useOnSheet();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 4, padding: 4, backgroundColor: onSheet ? c.surface3 : c.surface2, borderRadius: radius.control }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            aria-checked={on}
            style={{ flex: 1, minHeight: touch.min, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderRadius: radius.segment, backgroundColor: on ? c.action : 'transparent' }}
          >
            <Text kind="support" weight={600} tone={on ? 'onAction' : 'text2'} align="center">{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Chip({ label, on, role, onPress }: { label: string; on: boolean; role: 'radio' | 'checkbox'; onPress: () => void }) {
  const c = useColors();
  const onSheet = useOnSheet();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={label}
      aria-checked={on}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: touch.min, minWidth: 48, paddingHorizontal: 16, borderRadius: touch.min / 2, backgroundColor: on ? c.action : onSheet ? c.surface3 : c.surface2 }}
    >
      {role === 'checkbox' && on ? <Icon name="check" size={16} tone="onAction" /> : null}
      <Text kind="support" weight={500} tone={on ? 'onAction' : 'text'}>{label}</Text>
    </Pressable>
  );
}

/** ตัวเลือกจำนวนมาก แถวเดียวเลื่อนข้างได้ หรือขึ้นหลายแถว */
export function Chips<T extends string | number>({ label, options, value, onChange, scroll = false }: PickOne<T> & { scroll?: boolean }) {
  const chips = options.map((o) => <Chip key={o.value} label={o.label} role="radio" on={o.value === value} onPress={() => onChange(o.value)} />);
  return scroll ? (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ marginHorizontal: -layout.edge, flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: layout.edge }}
    >
      {chips}
    </ScrollView>
  ) : (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{chips}</View>
  );
}

export function CheckChips<T extends string>({ label, options, values, onChange }: {
  label: string; options: readonly Option<T>[]; values: readonly T[]; onChange: (values: T[]) => void;
}) {
  return (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = values.includes(o.value);
        return <Chip key={o.value} label={o.label} role="checkbox" on={on} onPress={() => onChange(on ? values.filter((v) => v !== o.value) : [...values, o.value])} />;
      })}
    </View>
  );
}

/** หน้าตาของสวิตช์ ตัวที่กดได้คือทั้งแถวใน ToggleRow */
export function Switch({ on }: { on: boolean }) {
  const c = useColors();
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: withTiming(on ? 20 : 0, { duration: motion.state }) }] }), [on]);
  return (
    <View style={{ width: 52, height: 32, borderRadius: 16, padding: 4, borderWidth: 0, backgroundColor: on ? c.action : 'transparent', boxShadow: `inset 0 0 0 1.5px ${on ? c.action : c.text3}` }}>
      <Animated.View style={[{ width: 24, height: 24, borderRadius: 12, backgroundColor: on ? c.onAction : c.text3 }, knob]} />
    </View>
  );
}
