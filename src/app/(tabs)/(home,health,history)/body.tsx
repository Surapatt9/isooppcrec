// น้ำหนักและไขมัน แยกค่าที่วัดจริงออกจากค่าที่แอปคำนวณ
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { bmi, fatMass, leanMass } from '@/analytics/bodyMetrics';
import { TrendChart } from '@/charts/TrendChart';
import { addDays, daysBetween, type LocalDay } from '@/engine/time';
import { useFormat, useT } from '@/i18n';
import { useTodayDate } from '@/queries/useLive';
import { useDaily, useLatest, useRecords, type DaySummary } from '@/queries/useMetric';
import { useSettings } from '@/queries/useSettings';
import { IconButton } from '@/ui/Button';
import { List, Section } from '@/ui/Card';
import { Segmented } from '@/ui/Choice';
import { EntrySheet, type Entry } from '@/ui/forms/EntrySheet';
import { Note } from '@/ui/Notice';
import { Readout } from '@/ui/PageHead';
import { RecordRow } from '@/ui/RecordRow';
import { Screen } from '@/ui/Screen';
import { ReadFailed, Skeleton, StateView } from '@/ui/StateView';
import { Text } from '@/ui/Text';
import { EmptyRow, ValueRow } from '@/ui/ValueRow';

/** เส้นลากข้ามได้ไม่เกินนี้ คนส่วนใหญ่ไม่ได้ชั่งทุกวัน */
const GAP_DAYS = 14;
const COMPUTED = { origin: 'computed', sourcePlatform: 'loop_health' } as const;
const MANUAL = { origin: 'manual', sourcePlatform: 'manual' } as const;

export default function BodyScreen() {
  const t = useT();
  const format = useFormat();
  const router = useRouter();
  const today = useTodayDate();
  const latest = useLatest(['weight', 'body_fat']);
  const recent = useRecords(['weight', 'body_fat'], null, today, 5);
  const height = useSettings().data?.profile.heightCm ?? null;
  const [entry, setEntry] = useState<Entry | null>(null);
  const add = () => setEntry({ form: 'body' });
  const { weight, body_fat: fat } = latest.data ?? {};
  const kg = weight?.value ?? null;
  const percent = fat?.value ?? null;
  const when = (r: NonNullable<typeof weight>) => format.when(r.measuredAt, r.timezone);
  const mass = (value: number) => format.value('fat_mass', value, 'kg');
  return (
    <Screen title={t('body.title')} right={<IconButton icon="plus" label={t('body.add')} onPress={add} />}>
      {latest.failed ? <ReadFailed onRetry={latest.reload} /> : null}
      {latest.loading ? <Skeleton blocks={[{ height: 64 }, { height: 200 }]} /> : null}
      {latest.data && !weight && !fat ? <StateView icon="scale" title={t('body.none')} body={t('body.noneWhy')} actions={[{ text: t('body.add'), icon: 'plus', onPress: add }]} /> : null}
      {weight ? <WeightTrend today={today} /> : null}
      {weight || fat ? (
        <>
          <Section title={t('body.measured')}>
            <List>
              {weight ? <ValueRow icon="scale" name={t('type.weight')} shown={format.value('weight', kg!, 'kg')} when={when(weight)} source={weight} /> : <EmptyRow icon="scale" name={t('type.weight')} why={t('why.notEntered')} onPress={add} />}
              {fat ? <ValueRow icon="percent" name={t('type.body_fat')} shown={format.value('body_fat', percent!, '%')} when={when(fat)} source={fat} /> : <EmptyRow icon="percent" name={t('type.body_fat')} why={t('why.notEntered')} onPress={add} />}
              {height === null ? (
                <EmptyRow icon="ruler" name={t('type.height')} why={t('body.addHeight')} onPress={() => router.push('/profile')} />
              ) : (
                <ValueRow icon="ruler" name={t('type.height')} shown={format.value('height', height, 'cm')} when={t('tab.profile')} source={MANUAL} />
              )}
            </List>
          </Section>
          {kg !== null && (height !== null || percent !== null) ? (
            <Section title={t('body.computed')}>
              <List>
                {height !== null ? <ValueRow icon="sigma" name={t('type.bmi')} shown={{ value: format.number(bmi(kg, height), 1), unit: '' }} when={t('body.bmiHow')} source={COMPUTED} /> : null}
                {percent !== null ? <ValueRow icon="sigma" name={t('type.fat_mass')} shown={mass(fatMass(kg, percent))} when={t('body.fatHow')} source={COMPUTED} /> : null}
                {percent !== null ? <ValueRow icon="sigma" name={t('type.lean_mass')} shown={mass(leanMass(kg, percent))} when={t('body.leanHow')} source={COMPUTED} /> : null}
              </List>
              {height !== null ? <Text kind="caption" tone="text2">{t('body.bmiNote')}</Text> : null}
            </Section>
          ) : null}
          {recent.data?.length ? (
            <Section title={t('glucose.recent')} action={{ text: t('common.history'), onPress: () => router.push('/history?kind=body') }}>
              <List inset={16}>{recent.data.map((r) => <RecordRow key={r.id} record={r} onEdit={setEntry} />)}</List>
            </Section>
          ) : null}
        </>
      ) : null}
      <EntrySheet entry={entry} onClose={() => setEntry(null)} />
    </Screen>
  );
}

function WeightTrend({ today }: { today: LocalDay }) {
  const t = useT();
  const [days, setDays] = useState<30 | 90>(90);
  const live = useDaily('weight', addDays(today, 1 - days), today);
  return (
    <View style={{ gap: 16 }}>
      {live.failed ? <ReadFailed onRetry={live.reload} /> : null}
      {live.loading ? <Skeleton blocks={[{ height: 64 }, { height: 200 }]} /> : null}
      {live.data?.days.length ? <WeightChart key={live.data.from} days={live.data.days} from={live.data.from} to={live.data.to} /> : null}
      {live.data && !live.data.days.length ? <Note text={t('body.noneInRange')} icon="circle-dashed" /> : null}
      <Segmented label={t('chart.period')} options={[{ value: 30, label: t('common.days', { n: 30 }) }, { value: 90, label: t('common.days', { n: 90 }) }]} value={days} onChange={setDays} />
    </View>
  );
}

function WeightChart({ days, from, to }: { days: readonly DaySummary[]; from: LocalDay; to: LocalDay }) {
  const t = useT();
  const format = useFormat();
  const [selected, setSelected] = useState<number | null>(null);
  const shown = days[selected ?? days.length - 1] ?? days.at(-1)!;
  const text = (d: DaySummary) => format.value('weight', d.value, d.unit);
  const inUnit = (d: DaySummary) => format.convert('weight', d.value, d.unit).value;
  const first = days[0]!;
  const last = days.at(-1)!;
  const change = Number((inUnit(last) - inUnit(first)).toFixed(1));
  const length = daysBetween(from, to);
  return (
    <View style={{ gap: 12 }}>
      <Readout shown={text(shown)} caption={format.nameOfDay(shown.day)} source={shown} />
      <TrendChart
        label={t('type.weight')} points={days.map((d) => ({ at: daysBetween(from, d.day), value: inUnit(d) }))} from={0} to={length} breakAfter={GAP_DAYS}
        ticks={[{ at: 0, label: format.day(from) }, { at: Math.round(length / 2), label: format.day(addDays(from, Math.round(length / 2))) }, { at: length, label: t('common.today') }]}
        showY={(v) => format.number(v, v % 1 ? 1 : 0)} describe={(i) => `${text(days[i]!).value} ${text(days[i]!).unit} ${format.nameOfDay(days[i]!.day)}`} selected={selected} onSelect={setSelected}
      />
      {days.length > 1 ? (
        <Text kind="support" tone="text2">
          {t(change === 0 ? 'body.same' : change < 0 ? 'body.down' : 'body.up', { change: format.number(Math.abs(change), 1), unit: text(last).unit, day: format.nameOfDay(first.day), n: days.length })}
        </Text>
      ) : null}
    </View>
  );
}
