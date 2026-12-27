// ตารางให้อ่านแทนกราฟ ซ่อนไว้ก่อนเพื่อไม่ให้หน้าเต็มไปด้วยตัวเลข
import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/i18n';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';

export function ChartTable({ columns, rows }: { columns: readonly string[]; rows: readonly (readonly string[])[] }) {
  const c = useColors();
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!rows.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Button text={t(open ? 'common.hideTable' : 'common.showTable')} kind="ghost" small icon="list" onPress={() => setOpen(!open)} />
      {open ? (
        <View>
          <Row cells={columns} head />
          {rows.map((cells, i) => (
            <View key={i} style={{ borderTopWidth: 1, borderTopColor: c.surface2 }}><Row cells={cells} /></View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Row({ cells, head = false }: { cells: readonly string[]; head?: boolean }) {
  return (
    <View accessible accessibilityLabel={cells.join(' ')} style={{ flexDirection: 'row', gap: 8, paddingVertical: head ? 8 : 12 }}>
      {cells.map((cell, i) => (
        <Text key={i} kind={head ? 'caption' : 'support'} weight={500} tone={head ? 'text3' : 'text'} align={i ? 'right' : 'left'} style={{ flex: i ? 1 : 1.4 }}>{cell}</Text>
      ))}
    </View>
  );
}
