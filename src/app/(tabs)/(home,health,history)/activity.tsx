// ก้าว พลังงาน และการออกกำลังกาย แยก Active ออกจาก Total และไม่บวกข้ามแหล่ง
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { activityScore } from '@/analytics/healthScore';
import { compare } from '@/analytics/trends';
import { BarChart } from '@/charts/BarChart';
import { ChartTable } from '@/charts/ChartTable';
import { ScoreRing } from '@/charts/ScoreRing';
import { addDays, dayRange, type LocalDay } from '@/engine/time';
import { useFormat, useT } from '@/i18n';
import { useActivity, useWorkouts, type ActivityDays, type Movement } from '@/queries/useActivity';
import { useTodayDate } from '@/queries/useLive';
import { Button, IconButton } from '@/ui/Button';
import { Card, List, Section } from '@/ui/Card';
import { Segmented } from '@/ui/Choice';
import { EntrySheet, type Entry } from '@/ui/forms/EntrySheet';
import { GoalsSheet } from '@/ui/forms/GoalsSheet';
import { Note } from '@/ui/Notice';
import { OriginTag } from '@/ui/OriginTag';
import { Readout } from '@/ui/PageHead';
import { RecordRow } from '@/ui/RecordRow';
import { Screen } from '@/ui/Screen';
import { ReadFailed, Skeleton } from '@/ui/StateView';
import { Text } from '@/ui/Text';
import { Value } from '@/ui/ValueRow';

const WORKOUT_DAYS = 30;
const SHOWN = 5;

export default function ActivityScreen() {
  const t = useT();
  const router = useRouter();
  const today = useTodayDate();
  const [length, setLength] = useState<7 | 30>(7);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [goals, setGoals] = useState(false);
  const live = useActivity(addDays(today, 1 - length), today, length);
  const workouts = useWorkouts(addDays(today, 1 - WORKOUT_DAYS), today);
  const add = () => setEntry({ form: 'workout' });
  const { data } = live;
  const moved = data ? Object.values(data.days).some((d) => d.length) : false;
  return (
    <Screen title={t('kind.activity')} right={<IconButton icon="plus" label={t('workout.add')} onPress={add} />}>
      {live.failed ? <ReadFailed onRetry={live.reload} /> : null}
      {live.loading ? <Skeleton blocks={[{ height: 160 }, { height: 200 }]} /> : null}
      {data ? (
        <>
          <Rings data={data} today={today} />
          <Section title={t('type.steps')} action={{ text: t('activity.adjustGoal'), onPress: () => setGoals(true) }}>
            {data.days.steps.length ? (
              <>
                <Segmented label={t('chart.period')} options={[{ value: 7, label: t('period.week') }, { value: 30, label: t('period.month') }]} value={length} onChange={setLength} />
                <Steps key={data.from} data={data} length={length} />
              </>
            ) : (
              <Note text={t('activity.noSteps')} icon="circle-dashed" />
            )}
          </Section>
          {data.days.active_calories.length || data.days.total_calories.length ? <Energy data={data} today={today} /> : null}
          <Section title={t('type.workout')} action={{ text: t('common.history'), onPress: () => router.push('/history?kind=activity') }}>
            {workouts.data?.length ? (
              <List inset={16}>{workouts.data.slice(0, SHOWN).map((r) => <RecordRow key={r.id} record={r} onEdit={setEntry} />)}</List>
            ) : (
              <Text kind="support" tone="text2">{t('workout.none')}</Text>
            )}
            <Button text={t('workout.add')} kind="secondary" icon="plus" onPress={add} />
          </Section>
          {moved ? <Note text={t('activity.oneSource')} icon="shield-check" /> : null}
          <GoalsSheet open={goals} goals={data.goals} only={['steps', 'activeMinutes', 'activeCalories']} onClose={() => setGoals(false)} />
        </>
      ) : null}
      <EntrySheet entry={entry} onClose={() => setEntry(null)} />
    </Screen>
  );
}

function Rings({ data, today }: { data: ActivityDays; today: LocalDay }) {
  const t = useT();
  const format = useFormat();
  const now = (type: Movement) => data.days[type].find((d) => d.day === today)?.value ?? null;
  const steps = now('steps');
  const small = [
    { type: 'active_minutes', goal: data.goals.activeMinutes, unit: t('unit.min') },
    { type: 'active_calories', goal: data.goals.activeCalories, unit: t('unit.kcal') },
  ] as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
      <ScoreRing
        size={156} stroke={14} tone="activity" value={steps === null ? null : activityScore(steps, data.goals.steps)} number={42}
        center={steps === null ? undefined : format.number(steps)} under={t('activity.ofGoal', { goal: format.number(data.goals.steps) })} label={t('type.steps')} showLabel={false}
      />
      <View style={{ flex: 1, gap: 20 }}>
        {small.map(({ type, goal, unit }) => {
          const value = now(type);
          return (
            <View key={type} accessible accessibilityLabel={`${t(`type.${type}`)} ${value === null ? t('common.noData') : `${format.number(value)} ${unit}`}`}>
              <Text kind="caption" tone="text2">{t(`type.${type}`)}</Text>
              <Text kind="value" tone={value === null ? 'text3' : 'text'}>{value === null ? '–' : format.number(value)}</Text>
              <Text kind="caption" tone="text3">{t('activity.goalIs', { goal: format.number(goal), unit })}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Steps({ data, length }: { data: ActivityDays; length: number }) {
  const t = useT();
  const format = useFormat();
  const days = dayRange(data.from, data.to);
  const byDay = new Map(data.days.steps.map((d) => [d.day, d]));
  const [selected, setSelected] = useState(() => days.findLastIndex((d) => byDay.has(d)));
  const shown = byDay.get(days[selected]!);
  const goal = data.goals.steps;
  const best = data.days.steps.reduce((a, b) => (b.value > a.value ? b : a));
  const { now, before, difference } = compare(data.days.steps, data.stepsBefore, length);
  // ผลต่างคิดจากตัวเลขที่เห็นบนจอ
  const by = difference === null ? null : Math.round(now!.average) - Math.round(before!.average);
  const text = (n: number | undefined) => (n === undefined ? '–' : format.number(n));
  return (
    <View style={{ gap: 16 }}>
      <Readout shown={{ value: text(shown?.value), unit: shown ? t('unit.count') : '' }} caption={shown ? format.nameOfDay(shown.day) : `${format.nameOfDay(days[selected]!)} · ${t('common.noData')}`} source={shown} />
      <BarChart
        label={t('type.steps')} goal={goal} showY={(v) => (v >= 1000 ? `${format.number(v / 1000, v % 1000 ? 1 : 0)}k` : format.number(v))}
        bars={days.map((d) => ({ value: byDay.get(d)?.value ?? null, label: length <= 7 ? format.day(d, 'weekday').split(' ')[0]! : format.day(d) }))}
        describe={(i) => `${format.nameOfDay(days[i]!)} ${byDay.has(days[i]!) ? `${text(byDay.get(days[i]!)?.value)} ${t('unit.count')}` : t('common.noData')}`} selected={selected} onSelect={setSelected}
      />
      <Text kind="support" tone="text2">{t('activity.best', { day: format.nameOfDay(best.day), value: format.number(best.value), met: data.days.steps.filter((d) => d.value >= goal).length, n: data.days.steps.length })}</Text>
      <Text kind="support" tone="text2">
        {by === null
          ? t('compare.notEnough')
          : t(by === 0 ? 'compare.same' : by > 0 ? 'compare.up' : 'compare.down', { change: format.number(Math.abs(by)), unit: t('unit.count'), before: text(before?.average), now: text(now?.average) })}
      </Text>
      <ChartTable columns={[t('chart.day'), t('type.steps')]} rows={[...data.days.steps].reverse().map((d) => [format.nameOfDay(d.day), format.number(d.value)])} />
    </View>
  );
}

function Energy({ data, today }: { data: ActivityDays; today: LocalDay }) {
  const t = useT();
  const format = useFormat();
  return (
    <Section title={t('activity.energy')}>
      <Card>
        <View style={{ flexDirection: 'row', gap: 16 }}>
          {(['active_calories', 'total_calories'] as const).map((type) => {
            const d = data.days[type].find((x) => x.day === today);
            return (
              <View key={type} style={{ flex: 1, gap: 2 }}>
                <Text kind="caption" tone="text2">{t(`type.${type}`)}</Text>
                <Value kind="value" shown={d ? format.value(type, d.value, d.unit) : { value: '–', unit: '' }} />
                <Text kind="caption" tone="text3">{t(type === 'active_calories' ? 'activity.activeIs' : 'activity.totalIs')}</Text>
                {d ? <OriginTag source={d} when={format.when(d.lastAt)} /> : null}
              </View>
            );
          })}
        </View>
      </Card>
    </Section>
  );
}
