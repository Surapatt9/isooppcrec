// ปุ่มทุกแบบต้องส่งการทำงานมาด้วย จึงสร้างปุ่มที่กดแล้วไม่เกิดอะไรไม่ได้
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useColors, useOnSheet } from './theme';
import { radius, touch, type Tone } from './tokens';

export type Action = () => void | Promise<unknown>;

/** งานที่ยังไม่เสร็จกดซ้ำไม่ได้ จึงไม่บันทึกหรือส่งสองครั้ง */
export function useBusy(run: Action): [busy: boolean, press: () => void] {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const press = () => {
    if (running.current) return;
    const work = run();
    if (!(work instanceof Promise)) return;
    running.current = true;
    setBusy(true);
    void work.finally(() => {
      running.current = false;
      setBusy(false);
    });
  };
  return [busy, press];
}

export interface ButtonProps {
  text: string;
  onPress: Action;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: IconName;
  disabled?: boolean;
  /** ปุ่มเตี้ยในการ์ด */
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({ text, onPress, kind = 'primary', icon, disabled = false, small = false, style }: ButtonProps) {
  const c = useColors();
  const onSheet = useOnSheet();
  const [busy, press] = useBusy(onPress);
  const look: Record<NonNullable<ButtonProps['kind']>, [string, Tone]> = {
    primary: [c.action, 'onAction'],
    secondary: [c.surface3, 'text'],
    danger: [onSheet ? c.surface : c.surface2, 'low'],
    ghost: ['transparent', 'text2'],
  };
  const [background, tone] = look[kind];
  return (
    <Pressable
      onPress={press}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={text}
      aria-disabled={disabled || busy}
      aria-busy={busy}
      style={({ pressed }) => [
        {
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
          minHeight: small ? touch.androidMin : touch.button, paddingHorizontal: 20, paddingVertical: 8,
          borderRadius: radius.control, backgroundColor: background, opacity: disabled ? 0.4 : pressed ? 0.72 : 1,
        },
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={c[tone]} /> : icon ? <Icon name={icon} size={20} tone={tone} /> : null}
      <Text kind={small ? 'label' : 'body'} weight={600} tone={tone} align="center" style={{ flexShrink: 1 }}>{text}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, tone = 'text' }: { icon: IconName; label: string; onPress: Action; tone?: Tone }) {
  const [busy, press] = useBusy(onPress);
  return (
    <Pressable
      onPress={press}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: touch.androidMin, height: touch.androidMin, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} size={22} tone={tone} />
    </Pressable>
  );
}

/** ข้อความที่กดได้ข้างหัวข้อ เช่น "ดูทั้งหมด" */
export function TextButton({ text, onPress, label, chevron = true }: { text: string; onPress: Action; label?: string; chevron?: boolean }) {
  const [busy, press] = useBusy(onPress);
  return (
    <Pressable
      onPress={press}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label ?? text}
      hitSlop={{ left: 8, right: 8 }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: touch.min, marginVertical: -8, opacity: pressed ? 0.6 : 1 })}
    >
      <Text kind="support" weight={500} tone="text2">{text}</Text>
      {chevron ? <Icon name="chevron-right" size={18} tone="text2" /> : null}
    </Pressable>
  );
}

/** พื้นที่กดได้ทั้งใบ เช่น การ์ดบนหน้าหลัก */
export function Tappable({ label, hint, onPress, style, children }: {
  label: string; hint?: string; onPress: Action; style?: StyleProp<ViewStyle>; children: ReactNode;
}) {
  const [busy, press] = useBusy(onPress);
  return (
    <Pressable onPress={press} disabled={busy} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} style={({ pressed }) => [style, pressed && { opacity: 0.72 }]}>
      <View pointerEvents="none">{children}</View>
    </Pressable>
  );
}
