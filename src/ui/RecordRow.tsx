// แถวของหนึ่งระเบียนในรายการย้อนหลัง แตะเพื่อแก้ไขได้เฉพาะค่าที่กรอกเอง
import { Pressable, View, type ViewStyle } from 'react-native';

import type { HealthRecord } from '@/engine/record';
import { localDay } from '@/engine/time';
import { useFormat, useT } from '@/i18n';
import { describe } from '@/i18n/describe';
import { editOf, type Entry } from './forms/EntrySheet';
import { OriginTag } from './OriginTag';
import { Text } from './Text';
import { Value } from './ValueRow';

const ROW: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8, paddingHorizontal: 16 };

export function RecordRow({ record, onEdit, detailFirst = false }: {
  record: HealthRecord;
  onEdit: (entry: Entry) => void;
  /** หน้าเฉพาะชนิดไม่ต้องบอกชื่อชนิดซ้ำทุกแถว เช่น แสดง "ก่อนอาหาร" แทน */
  detailFirst?: boolean;
}) {
  const t = useT();
  const format = useFormat();
  const d = describe(record, t, format);
  const day = format.nameOfDay(localDay(record.measuredEndAt && record.dataType === 'sleep_session' ? record.measuredEndAt : record.measuredAt, record.timezone));
  const title = detailFirst && d.detail ? d.detail : d.name;
  const spans = record.dataType === 'workout' || record.dataType === 'sleep_session';
  const when = [day, spans ? d.detail : format.time(record.measuredAt, record.timezone), !spans && !detailFirst ? d.detail : null].filter(Boolean).join(' · ');
  const suspect = record.validationStatus === 'suspect' ? t('record.suspect') : null;
  const edit = editOf(record);
  const body = (
    <>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text kind="label">{title}</Text>
        <Text kind="caption" tone="text2">{when}</Text>
        {suspect ? <Text kind="caption" tone="mid">{suspect}</Text> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Value shown={d.shown} kind="valueSmall" />
        <OriginTag source={record} />
      </View>
    </>
  );
  const label = [title, d.shown.value, d.shown.unit, when, t(`origin.${record.origin}`), suspect].filter(Boolean).join(' ');
  if (!edit) return <View accessible accessibilityLabel={label} style={ROW}>{body}</View>;
  return (
    <Pressable onPress={() => onEdit(edit)} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={t('record.editHint')} style={({ pressed }) => [ROW, { opacity: pressed ? 0.72 : 1 }]}>
      {body}
    </Pressable>
  );
}
