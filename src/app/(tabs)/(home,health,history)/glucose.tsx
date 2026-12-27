// น้ำตาลในเลือดจากเครื่องตรวจหรือที่กรอกเองเท่านั้น สายรัดไม่มีเซนเซอร์วัดน้ำตาล
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { mean } from '@/analytics/baseline';
import { ChartTable } from '@/charts/ChartTable';
import { TrendChart } from '@/charts/TrendChart';
import { MEAL_GROUPS, mealGroup, type HealthRecord } from '@/engine/record';
import { addDays, dayBounds, phoneTimezone } from '@/engine/time';
import { useDisplay, useFormat, useT } from '@/i18n';
import { useTodayDate } from '@/queries/useLive';
import { glucoseOf, inOneUnit, useRecords } from '@/queries/useMetric';
import { changeDisplay } from '@/queries/useSettings';
import { IconButton } from '@/ui/Button';
import { List, Section } from '@/ui/Card';
import { Segmented } from '@/ui/Choice';
import { EntrySheet, type Entry } from '@/ui/forms/EntrySheet';
import { Banner, Note } from '@/ui/Notice';
import { Readout } from '@/ui/PageHead';
import { RecordRow } from '@/ui/RecordRow';
import { Screen } from '@/ui/Screen';
import { ReadFailed, Skeleton, StateView } from '@/ui/StateView';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';

const DAYS = 14;
const SHOWN = 5;
const groupOf = (r: HealthRecord) => mealGroup(glucoseOf(r).meal_context);

export default function GlucoseScreen() {
  const t = useT();
  const router = useRouter();
  const { glucose: unit } = useDisplay();
  const today = useTodayDate();
  const live = useRecords(['blood_glucose'], null, today, 400);
  const [entry, setEntry] = useState<Entry | null>(null);
  const records = live.data && inOneUnit(live.data, unit);
  const add = () => setEntry({ form: 'glucose' });
  return (
    <Screen title={t('type.blood_glucose')} right={<IconButton icon="plus" label={t('glucose.add')} onPress={add} />}>
      <Banner icon="circle-x" tone="text2" title={t('glucose.notFromBand')} body={t('glucose.notFromBandSub')} />
      {live.failed ? <ReadFailed onRetry={live.reload} /> : null}
      {live.loading ? <Skeleton blocks={[{ height: 64 }, { height: 200 }]} /> : null}
      {records && !records.length ? <StateView icon="droplet" title={t('glucose.none')} body={t('glucose.noneWhy')} actions={[{ text: t('glucose.add'), icon: 'plus', onPress: add }]} /> : null}
      {records?.length ? (
        <>
          <Fortnight records={records} from={addDays(today, 1 - DAYS)} to={today} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Text kind="label" weight={400} tone="text2" style={{ flex: 1 }}>{t('form.unit')}</Text>
            <View style={{ width: 220 }}>
              <Segmented label={t('form.unit')} options={[{ value: 'mg/dL', label: 'mg/dL' }, { value: 'mmol/L', label: 'mmol/L' }]} value={unit} onChange={(glucose) => void changeDisplay({ glucose })} />
            </View>
          </View>
          <Weeks records={records} today={today} />
          <Section title={t('glucose.recent')} action={{ text: t('common.history'), onPress: () => router.push('/history?kind=glucose') }}>
            <List inset={16}>{records.slice(0, SHOWN).map((r) => <RecordRow key={r.id} record={r} detailFirst onEdit={(e) => setEntry({ ...e, edited: live.data!.find((x) => x.id === r.id) })} />)}</List>
          </Section>
        </>
      ) : null}
      <Note text={t('glucose.noDose')} icon="stethoscope" />
      <EntrySheet entry={entry} onClose={() => setEntry(null)} />
    </Screen>
  );
}

function Fortnight({ records, from, to }: { records: readonly HealthRecord[]; from: string; to: string }) {
  const t = useT();
  const c = useColors();
  const format = useFormat();
  const tz = phoneTimezone();
  const [selected, setSelected] = useState<number | null>(null);
  const start = Date.parse(dayBounds(from, tz).start);
  const end = Date.parse(dayBounds(to, tz).end);
  // เก่าไปใหม่ตามแกนเวลา ค่าที่น่าสงสัยไม่อยู่ในกราฟแต่ยังเห็นในรายการ
  const inside = records.filter((r) => r.validationStatus === 'valid' && Date.parse(r.measuredAt) >= start).reverse();
  const shown = inside[selected ?? inside.length - 1] ?? records[0]!;
  const line = (r: HealthRecord) => `${t(`meal.${glucoseOf(r).meal_context}`)} · ${format.when(r.measuredAt, r.timezone)}`;
  const text = (r: HealthRecord) => format.value('blood_glucose', r.value!, r.unit);
  if (!inside.length) {
    return (
      <View style={{ gap: 12 }}>
        <Readout shown={text(shown)} caption={line(shown)} source={shown} />
        <Note text={t('glucose.noneIn14')} icon="circle-dashed" />
      </View>
    );
  }
  const used = MEAL_GROUPS.filter((g) => inside.some((r) => groupOf(r) === g));
  return (
    <View style={{ gap: 16 }}>
      <Readout shown={text(shown)} caption={line(shown)} source={shown} />
      <TrendChart
        label={t('type.blood_glucose')} breakAfter={null} from={start} to={end}
        points={inside.map((r) => ({ at: Date.parse(r.measuredAt), value: r.value!, hollow: groupOf(r) === 'after', tone: groupOf(r) === 'other' ? 'text3' : 'text' }))}
        ticks={[{ at: start, label: format.day(from) }, { at: (start + end) / 2, label: format.day(addDays(from, DAYS / 2)) }, { at: end, label: t('common.today') }]}
        showY={(v) => format.number(v, v % 1 ? 1 : 0)} describe={(i) => `${text(inside[i]!).value} ${text(inside[i]!).unit} ${line(inside[i]!)}`} selected={selected} onSelect={setSelected}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        {used.map((g) => (
          <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: g === 'other' ? c.text3 : c.text, backgroundColor: g === 'after' ? 'transparent' : g === 'other' ? c.text3 : c.text }} />
            <Text kind="caption" tone="text2">{t(`glucose.group.${g}`)}</Text>
          </View>
        ))}
      </View>
      <ChartTable columns={[t('chart.day'), t('glucose.meal'), t('form.value')]} rows={[...inside].reverse().map((r) => [format.when(r.measuredAt, r.timezone), t(`meal.${glucoseOf(r).meal_context}`), text(r).value])} />
    </View>
  );
}

/** ค่าเฉลี่ย 7 วันนี้กับ 7 วันก่อน แยกตามช่วงอาหาร กลุ่มที่ไม่มีค่าเป็นขีด */
function Weeks({ records, today }: { records: readonly HealthRecord[]; today: string }) {
  const t = useT();
  const c = useColors();
  const format = useFormat();
  const { glucose: unit } = useDisplay();
  const tz = phoneTimezone();
  const edge = (day: string) => dayBounds(day, tz).start;
  const [older, newer] = [edge(addDays(today, -13)), edge(addDays(today, -6))];
  const rows = MEAL_GROUPS.flatMap((group) => {
    const values = (from: string, to: string | null) =>
      records.filter((r) => r.validationStatus === 'valid' && groupOf(r) === group && r.measuredAt >= from && (!to || r.measuredAt < to)).map((r) => r.value!);
    const pair = [values(newer, null), values(older, newer)];
    return pair.some((p) => p.length) ? [{ group, cells: pair.map((p) => (p.length ? format.number(mean(p), unit === 'mmol/L' ? 1 : 0) : '–')) }] : [];
  });
  if (!rows.length) return null;
  const line = (cells: readonly string[], head: boolean) => (
    <View accessible accessibilityLabel={cells.join(' ')} style={{ flexDirection: 'row', gap: 8, paddingVertical: head ? 8 : 12, borderTopWidth: head ? 0 : 1, borderTopColor: c.surface2 }}>
      {cells.map((cell, i) => <Text key={i} kind={head ? 'caption' : 'support'} weight={500} tone={head ? 'text2' : 'text'} align={i ? 'right' : 'left'} style={{ flex: i ? 1 : 1.8 }}>{cell}</Text>)}
    </View>
  );
  return (
    <Section title={t('glucose.weeks')}>
      <View>
        {line([t('glucose.averageIn', { unit }), t('compare.thisWeek'), t('compare.before')], true)}
        {rows.map((r) => <View key={r.group}>{line([t(`glucose.group.${r.group}`), ...r.cells], false)}</View>)}
      </View>
    </Section>
  );
}
