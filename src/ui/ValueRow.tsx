// แถวค่าสุขภาพ ต้องมีค่า หน่วย เวลา และที่มาครบ ขาดข้อใดโค้ดไม่ผ่านการตรวจ
import type { ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

import type { Shown } from '@/i18n/format';
import { useT } from '@/i18n';
import { Icon, type IconName } from './Icon';
import { OriginTag, type Source } from './OriginTag';
import { Text } from './Text';
import { layout, type TextKind } from './tokens';

const ROW: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: layout.rowMetric, paddingVertical: 8, paddingLeft: 16, paddingRight: 12 };

/** ตัวเลขกับหน่วย */
export function Value({ shown, kind = 'value' }: { shown: Shown; kind?: Extract<TextKind, 'value' | 'valueSmall' | 'display' | 'hero'> }) {
  return (
    <View accessible accessibilityLabel={`${shown.value} ${shown.unit}`} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, flexShrink: 1 }}>
      <Text kind={kind}>{shown.value}</Text>
      {shown.unit ? <Text kind="caption" tone="text2" size={kind === 'display' || kind === 'hero' ? 15 : undefined}>{shown.unit}</Text> : null}
    </View>
  );
}

export interface ValueRowProps {
  icon: IconName;
  name: string;
  shown: Shown;
  when: string;
  source: Source;
  /** บรรทัดเล็กใต้ค่า เช่น เทียบกับค่าปกติ */
  note?: string;
  onPress?: () => void;
}

export function ValueRow({ icon, name, shown, when, source, note, onPress }: ValueRowProps) {
  const t = useT();
  const body: ReactNode = (
    <>
      <View style={{ width: 24, alignItems: 'center' }}><Icon name={icon} size={22} tone="text2" /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text kind="label">{name}</Text>
        <OriginTag source={source} when={when} />
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Value shown={shown} />
        {note ? <Text kind="caption" tone="text2">{note}</Text> : null}
      </View>
      {onPress ? <Icon name="chevron-right" size={18} tone="text3" /> : null}
    </>
  );
  if (!onPress) return <View accessible style={[ROW, { paddingRight: 16 }]}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[name, shown.value, shown.unit, note, when, t(`origin.${source.origin}`)].filter(Boolean).join(' ')}
      style={({ pressed }) => [ROW, { opacity: pressed ? 0.72 : 1 }]}
    >
      {body}
    </Pressable>
  );
}

/** ชนิดที่ไม่มีค่า บอกเหตุผลแทนการแสดงเลข 0 หรือค่าประมาณ */
export function EmptyRow({ icon, name, why, onPress }: { icon: IconName; name: string; why: string; onPress?: () => void }) {
  const t = useT();
  const body = (
    <>
      <View style={{ width: 24, alignItems: 'center' }}><Icon name={icon} size={22} tone="text2" /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text kind="label">{name}</Text>
        <Text kind="caption" tone="text3">{why}</Text>
      </View>
      <Text kind="caption" tone="text3">{t('common.noData')}</Text>
      {onPress ? <Icon name="chevron-right" size={18} tone="text3" /> : null}
    </>
  );
  if (!onPress) return <View accessible style={[ROW, { paddingRight: 16 }]}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${name} ${t('common.noData')} ${why}`} style={({ pressed }) => [ROW, { opacity: pressed ? 0.72 : 1 }]}>
      {body}
    </Pressable>
  );
}
