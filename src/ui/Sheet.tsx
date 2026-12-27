// แผ่นเลื่อนขึ้น วาดในชั้นของแอปเอง ไม่ใช้ Modal ของระบบ เพราะ Modal จะลอยอยู่เหนือหน้าล็อกและเห็นค่าสุขภาพได้
import { useEffect, useId, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, useWindowDimensions, View, type HostInstance } from 'react-native';
import Animated, { Easing, FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { IconButton } from './Button';
import { focusOn, onSystemBack } from './system';
import { Text } from './Text';
import { OnSheet, useColors } from './theme';
import { layout, motion, radius } from './tokens';

let panels: ReadonlyMap<string, ReactNode> = new Map();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
function put(id: string, panel: ReactNode | null): void {
  if (panel === null && !panels.has(id)) return;
  const next = new Map(panels);
  if (panel === null) next.delete(id);
  else next.set(id, panel);
  panels = next;
  listeners.forEach((l) => l());
}

export interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Sheet({ open, title, onClose, children }: SheetProps) {
  const id = useId();
  useLayoutEffect(() => put(id, open ? <Panel title={title} onClose={onClose}>{children}</Panel> : null));
  useEffect(() => () => put(id, null), [id]);
  return null;
}

/** วางไว้ท้ายสุดใน src/app/_layout.tsx ใต้หน้าล็อก */
export function SheetHost() {
  const open = useSyncExternalStore(subscribe, () => panels, () => panels);
  return [...open].map(([id, panel]) => (
    <View key={id} style={{ position: 'absolute', inset: 0 }}>{panel}</View>
  ));
}

/** มีแผ่นเปิดอยู่ เนื้อหาข้างหลังต้องไม่ถูกอ่านให้ฟัง */
export const useSheetOpen = (): boolean => useSyncExternalStore(subscribe, () => panels.size > 0, () => false);

function Panel({ title, onClose, children }: Omit<SheetProps, 'open'>) {
  const c = useColors();
  const t = useT();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const heading = useRef<HostInstance>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const stop = onSystemBack(() => close.current());
    focusOn(heading.current);
    return stop;
  }, []);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Animated.View entering={FadeIn.duration(motion.state)} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.66)' }}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.closeSheet')} style={{ flex: 1 }} />
      </Animated.View>
      <Animated.View
        entering={SlideInDown.duration(motion.sheet).easing(Easing.bezier(0.16, 1, 0.3, 1))}
        accessibilityViewIsModal
        aria-modal
        accessibilityLabel={title}
        role="dialog"
        style={{ maxHeight: Math.min(720, height * 0.86), backgroundColor: c.surface2, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, paddingLeft: layout.edge, paddingRight: 8 }}>
          <View ref={heading} accessible accessibilityRole="header" accessibilityLabel={title} style={{ flex: 1 }}>
            <Text kind="heading">{title}</Text>
          </View>
          <IconButton icon="x" label={t('common.close')} onPress={onClose} />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: 16, paddingHorizontal: layout.edge, paddingTop: 8, paddingBottom: Math.max(28, insets.bottom + 12) }}
        >
          <OnSheet value>{children}</OnSheet>
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
