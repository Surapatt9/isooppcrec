// ข้อความแจ้งในหน้า และแถบสั้น ๆ ที่เลิกทำได้หลังลบ
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { IconButton, TextButton, type Action } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useColors, useOnSheet } from './theme';
import { layout, radius, type Tone } from './tokens';

/** คำอธิบายบรรทัดเล็กพร้อมไอคอน */
export function Note({ text, icon = 'info' }: { text: string; icon?: IconName }) {
  return (
    <View accessible accessibilityLabel={text} style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ paddingTop: 1 }}><Icon name={icon} size={18} tone="text3" /></View>
      <Text kind="caption" tone="text2" style={{ flex: 1 }}>{text}</Text>
    </View>
  );
}

export function Banner({ icon = 'triangle-alert', tone = 'mid', title, body, children }: {
  icon?: IconName; tone?: Tone; title: string; body?: string; children?: ReactNode;
}) {
  const c = useColors();
  const onSheet = useOnSheet();
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 12, backgroundColor: onSheet ? c.surface3 : c.surface2, borderRadius: radius.card, paddingVertical: 12, paddingHorizontal: 16 }}>
      <View style={{ paddingTop: 1 }}><Icon name={icon} size={22} tone={tone} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text kind="label">{title}</Text>
        {body ? <Text kind="caption" tone="text2">{body}</Text> : null}
        {children}
      </View>
    </View>
  );
}

interface Snack {
  id: number;
  text: string;
  action?: { text: string; run: Action };
  /** อยู่จนกว่าผู้ใช้จะกด ใช้กับสิ่งที่ต้องให้ผู้ใช้ตัดสินใจ */
  stays?: { onClose: () => void };
}
const SHOWN_MS = 6000;
let snack: Snack | null = null;
let count = 0;
const listeners = new Set<() => void>();
function setSnack(next: Snack | null): void {
  snack = next;
  listeners.forEach((l) => l());
}

export function showSnack(text: string, action?: Snack['action'], stays?: Snack['stays']): void {
  setSnack({ id: ++count, text, action, stays });
  AccessibilityInfo.announceForAccessibility(text);
}

export function SnackHost() {
  const c = useColors();
  const t = useT();
  const insets = useSafeAreaInsets();
  const now = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => snack,
    () => null,
  );
  useEffect(() => {
    if (!now || now.stays) return;
    const timer = setTimeout(() => setSnack(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [now]);
  if (!now) return null;
  const { action, stays } = now;
  return (
    <Animated.View
      key={now.id}
      entering={FadeIn}
      exiting={FadeOut}
      style={{ position: 'absolute', left: layout.edge, right: layout.edge, bottom: insets.bottom + 76, flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.control, backgroundColor: c.surface3 }}
    >
      <Text kind="support" style={{ flex: 1 }}>{now.text}</Text>
      {action ? (
        <TextButton
          text={action.text}
          chevron={false}
          onPress={async () => {
            setSnack(null);
            await action.run();
          }}
        />
      ) : null}
      {stays ? <IconButton icon="x" label={t('common.close')} onPress={() => { setSnack(null); stays.onClose(); }} /> : null}
    </Animated.View>
  );
}
