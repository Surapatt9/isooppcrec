// สถานะว่าง กำลังโหลด และผิดพลาด หน้าตาต่างกันชัดเจน เพื่อไม่ให้ "ไม่มีข้อมูล" ดูเหมือน "ยังโหลดไม่เสร็จ"
import { useEffect, type ReactNode } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { useT } from '@/i18n';
import { Button, type ButtonProps } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useColors } from './theme';
import { motion } from './tokens';

export function StateView({ icon, title, body, actions = [], children }: {
  icon?: IconName; title: string; body?: string; actions?: readonly ButtonProps[]; children?: ReactNode;
}) {
  return (
    <View style={{ gap: 20, paddingVertical: 24 }}>
      <View style={{ alignItems: 'center', gap: 12 }}>
        {icon ? <Icon name={icon} size={44} stroke={1.5} /> : null}
        <Text kind="heading" heading align="center">{title}</Text>
        {body ? <Text tone="text2" align="center">{body}</Text> : null}
      </View>
      {children}
      {actions.length ? <View style={{ gap: 12 }}>{actions.map((a) => <Button key={a.text} {...a} />)}</View> : null}
    </View>
  );
}

/** อ่านข้อมูลในเครื่องไม่สำเร็จ ไม่แสดงเป็นไม่มีข้อมูล */
export function ReadFailed({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return <StateView icon="triangle-alert" title={t('state.readFailed')} body={t('state.readFailedWhy')} actions={[{ text: t('common.retry'), kind: 'secondary', onPress: onRetry }]} />;
}

export function Skeleton({ blocks }: { blocks: readonly { height: number; width?: DimensionValue; round?: number }[] }) {
  const c = useColors();
  const t = useT();
  const still = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!still) opacity.set(withRepeat(withTiming(0.65, { duration: motion.skeleton }), -1, true));
    return () => cancelAnimation(opacity);
  }, [opacity, still]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={t('state.loading')} aria-busy style={[{ gap: 28 }, pulse]}>
      {blocks.map((b, i) => (
        <View key={i} style={{ height: b.height, width: b.width ?? '100%', borderRadius: b.round ?? 18, backgroundColor: c.surface3 }} />
      ))}
    </Animated.View>
  );
}
