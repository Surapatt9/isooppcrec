// การนอนทีละคืนและย้อนหลัง คืนที่ไม่มีข้อมูลบอกตรง ๆ และไม่คิดคะแนนให้
import { useState } from 'react';
import { View } from 'react-native';

import { BarChart } from '@/charts/BarChart';
import { ChartTable } from '@/charts/ChartTable';
import { ScoreRing } from '@/charts/ScoreRing';
import { SleepChart, STAGE_ROWS, STAGE_TONE } from '@/charts/SleepChart';
import { addDays, dayRange, minutesBetween, type LocalDay } from '@/engine/time';
import { useFormat, useT } from '@/i18n';
import { useTodayDate } from '@/queries/useLive';
import { removeEntry } from '@/queries/useManualEntry';
import { useNight, useNights, type Night, type NightDetail } from '@/queries/useSleep';
import { Button, IconButton } from '@/ui/Button';
import { Card, List, NavRow, Section } from '@/ui/Card';
import { Segmented } from '@/ui/Choice';
import { EntrySheet, type Entry } from '@/ui/forms/EntrySheet';
import { Note } from '@/ui/Notice';
import { OriginTag } from '@/ui/OriginTag';
import { Readout } from '@/ui/PageHead';
import { Screen } from '@/ui/Screen';
import { ReadFailed, Skeleton } from '@/ui/StateView';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';
import { Value } from '@/ui/ValueRow';

type Span = 'night' | 'week' | 'month';
const DAYS = { week: 7, month: 30 } as const;
const PREVIOUS = 7;

export default function SleepScreen() {
  const t = useT();
  const today = useTodayDate();
  const [span, setSpan] = useState<Span>('night');
  const [entry, setEntry] = useState<Entry | null>(null);
  return (
    <Screen title={t('type.sleep_session')} right={<IconButton icon="plus" label={t('sleep.enter')} onPress={() => setEntry({ form: 'sleep', day: today })} />}>
      <Segmented
        label={t('chart.period')}
        options={[{ value: 'night', label: t('period.night') }, { value: 'week', label: t('period.week') }, { value: 'month', label: t('period.month') }]}
        value={span} onChange={setSpan}
      />
      {span === 'night' ? <LastNight today={today} onEntry={setEntry} /> : <ManyNights key={span} from={addDays(today, 1 - DAYS[span])} to={today} />}
      <EntrySheet entry={entry} onClose={() => setEntry(null)} />
    </Screen>
  );
}

function LastNight({ today, onEntry }: { today: LocalDay; onEntry: (entry: Entry) => void }) {
  const t = useT();
  const format = useFormat();
  const [day, setDay] = useState(today);
  const live = useNight(day);
  const before = useNights(addDays(today, -PREVIOUS), today);
  if (live.failed) return <ReadFailed onRetry={live.reload} />;
  if (!live.data) return <Skeleton blocks={[{ height: 140 }, { height: 200 }]} />;
  const { night } = live.data;
  const others = (before.data?.nights ?? []).filter((n) => n.day !== day);
  return (
    <>
      {day === today ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text kind="heading" style={{ flex: 1 }}>{t('sleep.nightOf', { day: format.nameOfDay(day) })}</Text>
          <Button small kind="secondary" text={t('common.lastNight')} onPress={() => setDay(today)} />
        </View>
      )}
      {!night ? <NoNight isToday={day === today} onEnter={() => onEntry({ form: 'sleep', day })} /> : night.minutesAsleep === null ? <InBedOnly night={night} onEdit={() => onEntry({ form: 'sleep', edited: night.record })} /> : <Measured night={night} detail={live.data} />}
      {others.length ? (
        <Section title={t('sleep.earlier')}>
          <List inset={16}>
            {others.map((n) => (
              <NavRow
                key={n.day} name={format.nameOfDay(n.day)}
                sub={`${t(n.minutesAsleep === null ? 'sleep.inBed' : 'sleep.asleep')} · ${format.time(n.record.measuredAt, n.record.timezone)}–${format.time(n.record.measuredEndAt!, n.record.timezone)}`}
                right={<Value kind="valueSmall" shown={{ value: format.clockLength(n.minutesAsleep ?? n.minutesInBed), unit: t('unit.hour') }} />}
                onPress={() => setDay(n.day)}
              />
            ))}
          </List>
        </Section>
      ) : null}
    </>
  );
}

function NoNight({ isToday, onEnter }: { isToday: boolean; onEnter: () => void }) {
  const t = useT();
  return (
    <View style={{ gap: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
        <ScoreRing size={132} stroke={12} value={null} tone="sleep" number={50} label={t('type.sleep_score')} showLabel={false} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text kind="heading" heading>{t(isToday ? 'sleep.none' : 'sleep.noneThatNight')}</Text>
          <Text kind="caption" tone="text2">{t('sleep.noneWhy')}</Text>
        </View>
      </View>
      <Button text={t('sleep.enter')} icon="pencil" onPress={onEnter} />
    </View>
  );
}

/** ค่าที่กรอกเองรู้แค่เวลาบนเตียง จึงไม่มีวงคะแนนและไม่มีระยะการนอน */
function InBedOnly({ night, onEdit }: { night: Night; onEdit: () => void }) {
  const t = useT();
  const format = useFormat();
  const { record } = night;
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text kind="label" style={{ flex: 1 }}>{t('sleep.inBedManual')}</Text>
        <OriginTag source={record} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <Value kind="display" shown={{ value: format.clockLength(night.minutesInBed), unit: t('unit.hour') }} />
        <Text kind="support" tone="text2">{`${format.time(record.measuredAt, record.timezone)}–${format.time(record.measuredEndAt!, record.timezone)}`}</Text>
      </View>
      <Note text={t('sleep.manualWhy')} />
      {record.origin === 'manual' ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button small kind="secondary" text={t('common.edit')} onPress={onEdit} style={{ flex: 1 }} />
          <Button small kind="danger" text={t('entry.remove')} onPress={() => removeEntry(record)} style={{ flex: 1 }} />
        </View>
      ) : null}
    </Card>
  );
}

function Measured({ night, detail }: { night: Night; detail: NightDetail }) {
  const t = useT();
  const c = useColors();
  const format = useFormat();
  const asleep = night.minutesAsleep!;
  const off = Math.round(detail.goalMinutes - asleep);
  const sums = STAGE_ROWS.flatMap((stage) => {
    const minutes = detail.stages.filter((s) => s.stage === stage).reduce((sum, s) => sum + minutesBetween(s.startedAt, s.endedAt), 0);
    return minutes ? [{ stage, minutes }] : [];
  });
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
        <ScoreRing size={132} stroke={12} value={detail.score?.value ?? null} tone="sleep" number={50} under={t('unit.score')} label={t('type.sleep_score')} showLabel={false} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text kind="caption" tone="text2">{t('sleep.asleep')}</Text>
          <Value kind="display" shown={{ value: format.clockLength(asleep), unit: t('unit.hour') }} />
          <Text kind="caption" tone="text2">{t(off > 0 ? 'sleep.underGoal' : 'sleep.metGoal', { length: format.duration(Math.abs(off)) })}</Text>
          <Text kind="caption" weight={500}>{`${format.time(night.record.measuredAt, night.record.timezone)}–${format.time(night.record.measuredEndAt!, night.record.timezone)}`}</Text>
          <OriginTag source={night.record} />
        </View>
      </View>
      {detail.score ? <Note text={t('common.notMedical')} /> : null}
      {sums.length ? (
        <Section title={t('sleep.stages')}>
          <SleepChart stages={detail.stages} timezone={night.record.timezone} />
          <View style={{ gap: 12 }}>
            {[...sums].reverse().map(({ stage, minutes }) => (
              <View key={stage} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c[STAGE_TONE[stage]] }} />
                <Text kind="label" style={{ flex: 1 }}>{t(`stage.${stage}`)}</Text>
                <Text kind="valueSmall">{format.duration(minutes)}</Text>
              </View>
            ))}
          </View>
        </Section>
      ) : (
        <Note text={t('sleep.noStages')} icon="circle-dashed" />
      )}
    </>
  );
}

function ManyNights({ from, to }: { from: LocalDay; to: LocalDay }) {
  const t = useT();
  const format = useFormat();
  const live = useNights(from, to);
  const [selected, setSelected] = useState<number | null>(null);
  if (live.failed) return <ReadFailed onRetry={live.reload} />;
  if (!live.data) return <Skeleton blocks={[{ height: 64 }, { height: 200 }]} />;
  const { nights } = live.data;
  if (!nights.length) return <Note text={t('sleep.noneInRange')} icon="circle-dashed" />;
  const days = dayRange(from, to);
  const byDay = new Map(nights.map((n) => [n.day, n]));
  // เวลาหลับจริงกับเวลาบนเตียงเป็นคนละค่า จึงไม่วาดรวมกัน เลือกค่าที่ละเอียดกว่าถ้ามี
  const measured = nights.some((n) => n.minutesAsleep !== null);
  const minutes = (n?: Night) => (n ? (measured ? n.minutesAsleep : n.minutesInBed) : null);
  const last = days.findLastIndex((d) => minutes(byDay.get(d)) !== null);
  const index = selected ?? last;
  const night = byDay.get(days[index]!);
  const value = minutes(night);
  const name = t(measured ? 'sleep.asleep' : 'sleep.inBed');
  const counted = nights.filter((n) => minutes(n) !== null);
  const average = counted.reduce((sum, n) => sum + minutes(n)!, 0) / counted.length;
  const short = (day: LocalDay) => (days.length <= 7 ? format.day(day, 'weekday').split(' ')[0]! : format.day(day));
  return (
    <View style={{ gap: 16 }}>
      <Readout shown={value === null ? { value: '–', unit: '' } : { value: format.clockLength(value), unit: t('unit.hour') }} caption={`${format.nameOfDay(days[index]!)} · ${value === null ? t('common.noData') : name}`} source={night?.record} />
      <BarChart
        label={name} tone="sleep" bars={days.map((d) => { const m = minutes(byDay.get(d)); return { value: m === null ? null : m / 60, label: short(d) }; })}
        showY={(v) => format.number(v)} describe={(i) => { const m = minutes(byDay.get(days[i]!)); return `${format.nameOfDay(days[i]!)} ${m === null ? t('common.noData') : format.duration(m)}`; }}
        selected={index} onSelect={setSelected}
      />
      <Text kind="support" tone="text2">{t('sleep.average', { length: format.duration(average), n: counted.length })}</Text>
      {measured ? null : <Note text={t('sleep.manualWhy')} />}
      <ChartTable
        columns={[t('chart.day'), name, t('sleep.times')]}
        rows={counted.map((n) => [format.nameOfDay(n.day), format.clockLength(minutes(n)!), `${format.time(n.record.measuredAt, n.record.timezone)}–${format.time(n.record.measuredEndAt!, n.record.timezone)}`])}
      />
    </View>
  );
}
