// เมนูล่าง มีเฉพาะแท็บที่ใช้งานได้แล้ว แท็บ AI จะเพิ่มใน Phase 5
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useColors } from './theme';

export const TABS = [
  { route: '(home)', key: 'home', icon: 'house' },
  { route: '(health)', key: 'health', icon: 'heart-pulse' },
  { route: '(history)', key: 'history', icon: 'calendar-days' },
  { route: 'profile', key: 'profile', icon: 'user-round' },
] as const satisfies readonly { route: string; key: string; icon: IconName }[];

export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const c = useColors();
  const t = useT();
  const insets = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t('tab.menu')} style={{ flexDirection: 'row', paddingTop: 8, paddingHorizontal: 4, paddingBottom: Math.max(insets.bottom, 12), borderTopWidth: 1, borderTopColor: c.surface2, backgroundColor: c.bg }}>
      {TABS.map(({ route: name, key, icon }) => {
        const index = state.routes.findIndex((r) => r.name === name);
        const route = state.routes[index];
        if (!route) return null;
        const on = state.index === index;
        const press = () => {
          // กดแท็บเดิมซ้ำพากลับหน้าแรกของแท็บนั้น ซึ่ง stack รอฟังเหตุการณ์นี้อยู่
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!on && !event.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Pressable
            key={route.key}
            onPress={press}
            accessibilityRole="tab"
            accessibilityLabel={t(`tab.${key}`)}
            aria-selected={on}
            style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2 }}
          >
            <Icon name={icon} size={24} tone={on ? 'text' : 'text3'} stroke={on ? 2.25 : 1.75} />
            <Text kind="micro" weight={on ? 600 : 500} tone={on ? 'text' : 'text3'} align="center">{t(`tab.${key}`)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
