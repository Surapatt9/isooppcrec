// ชีพจรรายวันถึงรายปี เว้นว่างช่วงที่ไม่มีข้อมูล และบอกตรง ๆ เมื่อยังไม่มีแหล่งข้อมูล
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { ChartTable } from '@/charts/ChartTable';
import { TrendChart } from '@/charts/TrendChart';
import { addDays, dayBounds, daysBetween, phoneTimezone, type LocalDay } from '@/engine/time';
import { useFormat, useT } from '@/i18n';
import { useTodayDate } from '@/queries/useLive';
import { useDaily, useWithinDay, type DaySummary } from '@/queries/useMetric';
import { IconButton } from '@/ui/Button';
import { Segmented } from '@/ui/Choice';
import { Note } from '@/ui/Notice';
import { LINKS } from '@/ui/links';
import { LiveHeart } from '@/ui/LiveHeart';
import { Readout, Stats } from '@/ui/PageHead';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { ReadFailed, Skeleton, StateView } from '@/ui/StateView';
import { LinkRow, List, Section } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { View } from 'react-native';

type Span = 'day' | 'week' | 'month';
const DAYS: Record<Exclude<Span, 'day'>, number> = { week: 7, month: 30 };
/** ห่างกันเกินนี้ถือว่าขาดข้อมูล ไม่ลากเส้นต่อ */
const GAP_MS = 15 * 60_000;

export default function HeartRateScreen() {
  const t = useT();
  const today = useTodayDate();
  const [span, setSpan] = useState<Span>('day');
  const [info, setInfo] = useState(false);
  return (
    <Screen title={t('type.heart_rate')} right={<IconButton icon="info" label={t('heart.how')} onPress={() => setInfo(true)} />}>
      <Segmented
        label={t('chart.period')}
        options={[{ value: 'day', label: t('period.day') }, { value: 'week', label: t('period.week') }, { value: 'month', label: t('period.month') }]}
        value={span}
        onChange={setSpan}
      />
      {span === 'day' ? <LiveHeart /> : null}
      {span === 'day' ? <OneDay day={today} /> : <ManyDays key={span} from={addDays(today, 1 - DAYS[span])} to={today} />}
      <RestingHeartRate today={today} />
      <Sheet open={info} title={t('heart.how')} onClose={() => setInfo(false)}>
        <Text tone="text2">{t('heart.howBody')}</Text>
        <Note text={t('heart.emergency')} icon="triangle-alert" />
        <List><LinkRow icon="heart-pulse" name={t('link.emergency')} sub={t('link.emergencySub')} url={LINKS.emergency} /></List>
      </Sheet>
    </Screen>
  );
}

function Nothing() {
  const t = useT();
  const router = useRouter();
  return (
    <StateView
      icon="heart" title={t('heart.none')} body={t('heart.noneWhy')}
      actions={[{ text: t('setup.title'), kind: 'secondary', icon: 'bluetooth', onPress: () => router.push('/device') }]}
    />
  );
}

function OneDay({ day }: { day: LocalDay }) {
  const t = useT();
  const format = useFormat();
  const live = useWithinDay('heart_rate', day);
  const [selected, setSelected] = useState<number | null>(null);
  if (live.failed) return <ReadFailed onRetry={live.reload} />;
  if (!live.data) return <Skeleton blocks={[{ height: 64 }, { height: 200 }]} />;
  const { points, source } = live.data;
  if (!points.length) return <Nothing />;
  const bounds = dayBounds(day, phoneTimezone());
  const from = Date.parse(bounds.start);
  const to = Date.parse(bounds.end);
  const shown = points[selected ?? points.length - 1] ?? points.at(-1)!;
  const values = points.map((p) => p.value);
  const unit = t('unit.bpm');
  const whole = (n: number) => ({ value: format.number(n), unit: '' });
  return (
    <View style={{ gap: 16 }}>
      <Readout shown={{ value: format.number(shown.value), unit }} caption={selected === null ? t('chart.latestAt', { time: format.time(shown.at) }) : format.time(shown.at)} source={source} />
      <TrendChart
        label={t('type.heart_rate')} tone="heart" points={points} from={from} to={to} breakAfter={GAP_MS}
        ticks={[0, 6, 12, 18, 24].map((h) => ({ at: from + h * 3_600_000, label: `${String(h).padStart(2, '0')}:00` }))}
        showY={(v) => format.number(v)} describe={(i) => `${format.number(points[i]!.value)} ${unit} ${format.time(points[i]!.at)}`} selected={selected} onSelect={setSelected}
      />
      <Stats items={[
        { name: t('common.average'), shown: whole(values.reduce((a, b) => a + b, 0) / values.length) },
        { name: t('common.lowest'), shown: whole(Math.min(...values)) },
        { name: t('common.highest'), shown: whole(Math.max(...values)) },
      ]} />
      <Note text={t('chart.gaps')} icon="circle-dashed" />
    </View>
  );
}

function ManyDays({ from, to }: { from: LocalDay; to: LocalDay }) {
  const live = useDaily('heart_rate', from, to);
  if (live.failed) return <ReadFailed onRetry={live.reload} />;
  if (!live.data) return <Skeleton blocks={[{ height: 64 }, { height: 200 }]} />;
  return live.data.days.length ? <DayChart days={live.data.days} from={from} to={to} name="heart_rate" /> : <Nothing />;
}

function DayChart({ days, from, to, name, band }: { days: readonly DaySummary[]; from: LocalDay; to: LocalDay; name: 'heart_rate' | 'resting_heart_rate'; band?: readonly [number, number] }) {
  const t = useT();
  const format = useFormat();
  const [selected, setSelected] = useState<number | null>(null);
  const length = daysBetween(from, to);
  const unit = t('unit.bpm');
  const shown = days[selected ?? days.length - 1] ?? days.at(-1)!;
  const range = (d: DaySummary) => (d.min === d.max ? format.number(d.value) : `${format.number(d.min)}–${format.number(d.max)}`);
  return (
    <View style={{ gap: 16 }}>
      <Readout shown={{ value: format.number(shown.value), unit }} caption={`${format.nameOfDay(shown.day)} · ${t('common.average')}`} source={shown} />
      <TrendChart
        label={t(`type.${name}`)} tone="heart" band={band} points={days.map((d) => ({ at: daysBetween(from, d.day), value: d.value }))} from={0} to={Math.max(1, length)} breakAfter={1}
        ticks={[0, Math.round(length / 2), length].map((at) => ({ at, label: format.day(addDays(from, at)) }))}
        showY={(v) => format.number(v)} describe={(i) => `${format.nameOfDay(days[i]!.day)} ${format.number(days[i]!.value)} ${unit}`} selected={selected} onSelect={setSelected}
      />
      <ChartTable columns={[t('chart.day'), t('common.average'), t('chart.range')]} rows={[...days].reverse().map((d) => [format.nameOfDay(d.day), format.number(d.value), range(d)])} />
    </View>
  );
}

/** แสดงเมื่อมีค่าเท่านั้น ช่วงปกติขึ้นเมื่อครบ 14 คืน */
function RestingHeartRate({ today }: { today: LocalDay }) {
  const t = useT();
  const format = useFormat();
  const from = addDays(today, -27);
  const { data } = useDaily('resting_heart_rate', from, today);
  if (!data?.days.length) return null;
  const { usual } = data;
  return (
    <Section title={t('type.resting_heart_rate')}>
      <DayChart days={data.days} from={from} to={today} name="resting_heart_rate" band={usual ? [usual.low, usual.high] : undefined} />
      <Note text={usual ? t('chart.usual', { low: format.number(usual.low), high: format.number(usual.high) }) : t('chart.usualLater')} />
    </Section>
  );
}
