// ค่าทุกตัวบอกที่มาด้วยไอคอนและคำ ไม่ใช้สีอย่างเดียว ป้ายมี 5 แบบตาม SCREEN_SPEC หัวข้อ 4
import { View } from 'react-native';

import type { HealthRecord } from '@/engine/record';
import { useT } from '@/i18n';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type Source = Pick<HealthRecord, 'origin' | 'sourcePlatform'>;

const ICONS: Record<Source['origin'], IconName> = {
  device: 'watch', platform: 'link-2', manual: 'pencil', computed: 'sigma', simulated: 'flask-conical',
};

export function OriginTag({ source, when }: { source: Source; /** เวลาของค่า ค่าเก่าจึงไม่ดูเหมือนค่าใหม่ */ when?: string }) {
  const t = useT();
  const { origin, sourcePlatform } = source;
  const name =
    origin === 'platform' && (sourcePlatform === 'apple_health' || sourcePlatform === 'health_connect')
      ? t(`origin.${sourcePlatform}`)
      : t(`origin.${origin}`);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon name={ICONS[origin]} size={14} tone="text3" />
      <Text kind="caption" tone="text3" style={{ flexShrink: 1 }}>{when ? `${name} · ${when}` : name}</Text>
    </View>
  );
}
