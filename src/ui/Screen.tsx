// โครงของทุกหน้า: หัวเรื่อง ส่วนที่เลื่อนได้ และปุ่มค้างด้านล่าง
import { useRouter } from 'expo-router';
import type { ReactNode, Ref } from 'react';
import { KeyboardAvoidingView, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { IconButton } from './Button';
import { Text } from './Text';
import { useColors } from './theme';
import { layout } from './tokens';

export interface ScreenProps {
  title?: string;
  /** หน้าแรกของแท็บไม่มีปุ่มกลับ หัวเรื่องใหญ่ชิดซ้าย */
  root?: boolean;
  sub?: string;
  right?: ReactNode;
  footer?: ReactNode;
  gap?: number;
  /** แทนการย้อนกลับปกติ เช่น ย้อนทีละขั้นของแบบฟอร์ม */
  onBack?: () => void;
  center?: boolean;
  scrollRef?: Ref<ScrollViewInstance>;
  children: ReactNode;
}

/** ย้อนกลับ หรือไปหน้าหลักเมื่อเปิดหน้านี้ตรง ๆ จากลิงก์ */
export function useGoBack(): () => void {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/'));
}

export function Screen({ title, root = false, sub, right, footer, gap = layout.section, onBack, center = false, scrollRef, children }: ScreenProps) {
  const c = useColors();
  const t = useT();
  const insets = useSafeAreaInsets();
  const back = useGoBack();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top || 8 }}>
      {root ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 56, paddingLeft: layout.edge, paddingRight: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text kind="title" heading>{title}</Text>
            {sub ? <Text kind="caption" tone="text2">{sub}</Text> : null}
          </View>
          {right}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 8 }}>
          <View style={{ minWidth: 48 }}><IconButton icon="chevron-left" label={t('common.back')} onPress={onBack ?? back} /></View>
          <View style={{ flex: 1 }}>{title ? <Text kind="heading" heading level={1} align="center">{title}</Text> : null}</View>
          <View style={{ minWidth: 48, alignItems: 'flex-end' }}>{right}</View>
        </View>
      )}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap, paddingHorizontal: layout.edge, paddingTop: 8, paddingBottom: 32, flexGrow: 1, justifyContent: center ? 'center' : undefined }}
        >
          {children}
        </ScrollView>
        {footer ? <View style={{ gap: 12, paddingHorizontal: layout.edge, paddingTop: 12, paddingBottom: Math.max(20, insets.bottom + 8) }}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </View>
  );
}
