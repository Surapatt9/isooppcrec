// หัวของกราฟ: ค่าที่เลือกอยู่ เวลา และที่มา ตัวเลขเปลี่ยนตามจุดที่ลากอ่าน
import { View } from 'react-native';

import type { Shown } from '@/i18n';
import { OriginTag, type Source } from './OriginTag';
import { Text } from './Text';
import { Value } from './ValueRow';

export function Readout({ shown, caption, source }: { shown: Shown; caption: string; source?: Source | null }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12, minHeight: 64 }}>
      <View style={{ flex: 1 }}>
        <Value kind="display" shown={shown} />
        <Text kind="caption" tone="text2">{caption}</Text>
      </View>
      {source ? <OriginTag source={source} /> : null}
    </View>
  );
}

/** ตัวเลขย่อย 2–4 ช่อง */
export function Stats({ items }: { items: readonly { name: string; shown: Shown }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {items.map((s) => (
        <View key={s.name} accessible accessibilityLabel={`${s.name} ${s.shown.value} ${s.shown.unit}`} style={{ flexGrow: 1, flexBasis: 72 }}>
          <Text kind="caption" tone="text2">{s.name}</Text>
          <Text kind="value">{s.shown.value}</Text>
          {s.shown.unit ? <Text kind="micro" tone="text3">{s.shown.unit}</Text> : null}
        </View>
      ))}
    </View>
  );
}
