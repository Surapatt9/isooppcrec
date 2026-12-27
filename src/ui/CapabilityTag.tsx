// สถานะของข้อมูลแต่ละชนิดจากสายรัด บอกด้วยไอคอนและคำเสมอ
import { View } from 'react-native';

import type { CapabilityStatus } from '@/queries/useDevice';
import { useT } from '@/i18n';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import type { Tone } from './tokens';

const LOOK: Record<CapabilityStatus, [IconName, Tone]> = {
  CONFIRMED: ['circle-check', 'good'],
  PARTIALLY_SUPPORTED: ['circle-dashed', 'mid'],
  NOT_SUPPORTED: ['circle-x', 'text2'],
  UNKNOWN: ['circle-help', 'text2'],
  MANUAL_ENTRY: ['pencil', 'text2'],
};

export function CapabilityTag({ status }: { status: CapabilityStatus }) {
  const t = useT();
  const [icon, tone] = LOOK[status];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon name={icon} size={16} tone={tone} />
      <Text kind="caption" tone="text2">{t(`capability.${status}`)}</Text>
    </View>
  );
}
