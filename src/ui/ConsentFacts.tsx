// ห้าข้อที่หน้าขอความยินยอมทุกหน้าต้องบอก: ส่งอะไร ให้ใคร ที่ไหน นานเท่าใด และถอนอย่างไร
import { View } from 'react-native';

import { useT } from '@/i18n';
import type { ConsentText } from '@/queries/usePrivacy';
import { List } from './Card';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

const FACTS = [['what', 'send'], ['who', 'building-2'], ['where', 'globe'], ['howLong', 'clock'], ['withdraw', 'undo-2']] as const satisfies readonly [keyof ConsentText, IconName][];
/** ข้อที่ไม่ส่งข้อมูลออกใช้คำและไอคอนที่ไม่ชวนให้คิดว่าส่ง */
const LOCAL = [['what', 'database'], ['who', 'user-round'], ['where', 'smartphone'], ['howLong', 'clock'], ['withdraw', 'undo-2']] as const satisfies typeof FACTS | readonly [keyof ConsentText, IconName][];

export function ConsentFacts({ text, local = false }: { text: ConsentText; local?: boolean }) {
  const t = useT();
  return (
    <List>
      {(local ? LOCAL : FACTS).map(([key, icon]) => (
        <View key={key} accessible style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, paddingHorizontal: 16 }}>
          <View style={{ width: 24, alignItems: 'center', paddingTop: 2 }}><Icon name={icon} size={20} tone="text2" /></View>
          <View style={{ flex: 1 }}>
            <Text kind="caption" tone="text3">{t(local && key !== 'howLong' && key !== 'withdraw' ? `consent.local.${key}` : `consent.${key}`)}</Text>
            <Text kind="label" weight={400}>{text[key]}</Text>
          </View>
        </View>
      ))}
    </List>
  );
}
