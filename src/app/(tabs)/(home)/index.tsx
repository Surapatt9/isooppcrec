// หน้าหลัก: สามวงของวันนี้ แล้วตามด้วยค่าที่มีจริง ค่าที่ยังไม่มีซ่อนไว้จนกว่าจะกดดู
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { recoveryLevel } from '@/analytics/recoveryScore';
import { ScoreRing } from '@/charts/ScoreRing';
import type { DataType, HealthRecord } from '@/engine/record';
import { minuteOfDay, phoneTimezone } from '@/engine/time';
import { useFormat, useT, type TextKey } from '@/i18n';
import { describe } from '@/i18n/describe';
import { useBand, usePairedBands } from '@/queries/useDevice';
import { useNow, useTodayDate } from '@/queries/useLive';
import { NIGHTS_NEEDED, useToday, type LatestType, type Today } from '@/queries/useToday';
import { bandStatus } from '@/ui/bandStatus';
import { Button, IconButton } from '@/ui/Button';
import { Card, CardButton, List, NavRow, Section } from '@/ui/Card';
import { EntrySheet, isForm, type Entry } from '@/ui/forms/EntrySheet';
import { QuickEntry } from '@/ui/forms/QuickEntry';
import { Icon } from '@/ui/Icon';
import { OriginTag, type Source } from '@/ui/OriginTag';
import { ScoreSheet, type ScoreName } from '@/ui/ScoreSheet';
import { Screen } from '@/ui/Screen';
import { ReadFailed, Skeleton } from '@/ui/StateView';
import { Text } from '@/ui/Text';
import { FORM_FOR, PAGE_OF, TYPE_ICON } from '@/ui/typeLook';
import { useColors } from '@/ui/theme';
import { radius, type Tone } from '@/ui/tokens';
import { EmptyRow, Value, ValueRow } from '@/ui/ValueRow';

const greeting = (minutes: number): TextKey =>
  minutes < 300 || minutes >= 1260 ? 'home.night' : minutes < 720 ? 'home.morning' : minutes < 1020 ? 'home.afternoon' : 'home.evening';
const RECOVERY_TONE: Record<ReturnType<typeof recoveryLevel>, Tone> = { ready: 'good', moderate: 'mid', rest: 'low' };

/** ลำดับของแถวค่าล่าสุด ชีพจร การนอน และก้าวมีการ์ดของตัวเองแล้ว */
const ROWS = [
  'blood_glucose', 'weight', 'body_fat', 'blood_pressure', 'workout', 'resting_heart_rate', 'hrv', 'spo2', 'respiratory_rate', 'skin_temperature',
] as const satisfies readonly LatestType[];
const MOVES = ['distance', 'active_minutes', 'active_calories'] as const;

export default function HomeScreen() {
  const t = useT();
  const format = useFormat();
  const now = useNow();
  const day = useTodayDate();
  const today = useToday(day);
  const [adding, setAdding] = useState(false);
  const [score, setScore] = useState<ScoreName | null>(null);
  const data = today.data;
  return (
    <Screen
      root
      title={t(greeting(minuteOfDay(now, phoneTimezone())))}
      sub={data?.empty ? t('home.firstDay') : format.day(day, 'long')}
      right={<IconButton icon="plus" label={t('entry.title')} onPress={() => setAdding(true)} />}
    >
      <BandRow />
      {today.failed ? <ReadFailed onRetry={today.reload} /> : null}
      {today.loading ? <Skeleton blocks={[{ height: 160 }, { height: 96 }, { height: 220 }]} /> : null}
      {data ? (
        <>
          <Hero today={data} onScore={setScore} />
          {data.empty ? <FirstDay onAdd={() => setAdding(true)} /> : <Values today={data} onScore={setScore} />}
          <ScoreSheet score={score} record={score ? data.scores[`${score}_score`] : null} nights={data.measuredNights} needed={NIGHTS_NEEDED} onClose={() => setScore(null)} />
        </>
      ) : null}
      <QuickEntry open={adding} onClose={() => setAdding(false)} />
      <LinkedEntry />
    </Screen>
  );
}

/** ลิงก์ /?add=glucose จากแอปอื่นหรือทางลัดบนไอคอน เปิดแบบฟอร์มเปล่าให้กรอก ไม่รับค่าสุขภาพจากลิงก์ */
function LinkedEntry() {
  const router = useRouter();
  const { add } = useLocalSearchParams<{ add?: string }>();
  return <EntrySheet entry={isForm(add) ? { form: add } : null} onClose={() => router.setParams({ add: undefined })} />;
}

function BandRow() {
  const t = useT();
  const c = useColors();
  const router = useRouter();
  const band = useBand();
  const paired = usePairedBands().data ?? [];
  const now = bandStatus(band, paired, t);
  const battery = band.connected ? band.device?.info.battery : undefined;
  return (
    <CardButton
      label={[now.title, now.sub, band.connected && band.heart.bpm !== null ? `${t('type.heart_rate')} ${band.heart.bpm} ${t('unit.bpm')}` : '', battery === undefined ? '' : `${t('band.battery')} ${battery}%`].join(' ')}
      onPress={() => router.push('/device')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 8, paddingHorizontal: 16, borderRadius: radius.control, backgroundColor: c.surface }}
    >
      <Icon name={now.icon} size={20} tone={now.tone} />
      <Text kind="support" weight={500} style={{ flex: 1 }}>{now.title}</Text>
      {band.simulated ? <Text kind="caption" tone="mid">{t('origin.simulated')}</Text> : null}
      {band.connected && band.heart.bpm !== null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="heart-pulse" size={16} tone="heart" />
          <Text kind="support" weight={600} number>{String(band.heart.bpm)}</Text>
        </View>
      ) : null}
      {battery === undefined ? null : <Text kind="support" weight={600} number>{`${battery}%`}</Text>}
      <Icon name="chevron-right" size={18} tone="text3" />
    </CardButton>
  );
}

function Hero({ today, onScore }: { today: Today; onScore: (score: ScoreName) => void }) {
  const t = useT();
  const format = useFormat();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const narrow = width < 375;
  const [side, middle] = narrow ? [88, 128] : [96, 142];
  const { sleep_score: sleep, recovery_score: recovery } = today.scores;
  const level = recovery?.value == null ? null : recoveryLevel(recovery.value);
  const steps = today.movement.steps;
  const asleep = today.sleep?.minutesAsleep ?? null;
  const nothing = !level && sleep?.value == null && today.activity === null;
  return (
    <View style={{ gap: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -4 }}>
        <ScoreRing
          size={side} stroke={9} number={narrow ? 30 : 34} tone="sleep" value={sleep?.value ?? null} label={t('type.sleep_session')}
          under={asleep === null ? undefined : t('home.asleep', { length: format.clockLength(asleep) })} onPress={() => router.push('/sleep')}
        />
        <ScoreRing
          size={middle} stroke={13} number={narrow ? 50 : 56} tone={level ? RECOVERY_TONE[level] : 'text3'} value={recovery?.value ?? null} label={t('home.recovery')}
          under={level ? t(`recovery.${level}`) : undefined} onPress={() => onScore('recovery')}
        />
        <ScoreRing
          size={side} stroke={9} number={narrow ? 30 : 34} unit="%" tone="activity" value={today.activity} label={t('kind.activity')}
          under={steps ? `${format.number(steps.value)} ${t('unit.count')}` : undefined} onPress={() => router.push('/activity')}
        />
      </View>
      {level ? (
        <Text align="center">{t(`recovery.${level}Advice`)}</Text>
      ) : nothing ? (
        <View style={{ gap: 4 }}>
          <Text kind="heading" align="center">{t('home.ringsEmpty')}</Text>
          <Text kind="support" tone="text2" align="center">{t(today.empty ? 'home.ringsEmptyHow' : 'home.ringsWaiting')}</Text>
        </View>
      ) : (
        <Text kind="support" tone="text2" align="center">
          {today.measuredNights < NIGHTS_NEEDED ? t('home.nightsSoFar', { n: today.measuredNights, needed: NIGHTS_NEEDED }) : t('home.noScoreToday')}
        </Text>
      )}
    </View>
  );
}

function FirstDay({ onAdd }: { onAdd: () => void }) {
  const t = useT();
  const router = useRouter();
  return (
    <>
      <List>
        <NavRow icon="watch" name={t('home.connectBand')} sub={t('home.connectBandSub')} onPress={() => router.push('/device/setup')} />
        <NavRow icon="pencil" name={t('entry.title')} sub={t('home.addSub')} onPress={onAdd} />
      </List>
      <Section title={t('home.whatWhen')}>
        <Card>
          {(['now', 'band', 'nights'] as const).map((k) => (
            <View key={k} style={{ flexDirection: 'row', gap: 12 }}>
              <Text kind="label" style={{ width: 96 }}>{t(`home.when.${k}`)}</Text>
              <Text kind="support" tone="text2" style={{ flex: 1 }}>{t(`home.what.${k}`)}</Text>
            </View>
          ))}
        </Card>
      </Section>
    </>
  );
}

function Values({ today, onScore }: { today: Today; onScore: (score: ScoreName) => void }) {
  const t = useT();
  const format = useFormat();
  const router = useRouter();
  const [showEmpty, setShowEmpty] = useState(false);
  const [entry, setEntry] = useState<Entry | null>(null);
  const health = today.scores.health_score;
  const { steps } = today.movement;
  const known = ROWS.flatMap((type) => today.latest[type] ?? []);
  const moves = MOVES.flatMap((type) => (today.movement[type] ? [{ type, ...today.movement[type] }] : []));
  const missing: DataType[] = [
    ...(today.heart || today.latest.heart_rate ? [] : ['heart_rate' as const]),
    ...(today.sleep || today.latest.sleep_session ? [] : ['sleep_session' as const]),
    ...(steps ? [] : ['steps' as const]),
    ...ROWS.filter((type) => !today.latest[type]),
  ];
  const open = (type: DataType) => {
    const page = PAGE_OF[type];
    return page ? () => router.push(page) : undefined;
  };
  return (
    <>
      {health?.value == null ? null : (
        <CardButton label={`${t('type.health_score')} ${health.value}`} onPress={() => onScore('health')} style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Text kind="display">{String(health.value)}</Text>
          <View style={{ flex: 1 }}>
            <Text kind="label">{t('type.health_score')}</Text>
            <Text kind="caption" tone="text2">{t('home.healthScoreHow')}</Text>
          </View>
          <Icon name="info" size={20} tone="text2" />
        </CardButton>
      )}
      <Today3 today={today} />
      {known.length || moves.length ? (
        <Section title={t('home.latest')}>
          <List>
            {known.map((r) => <RecordRow key={r.dataType} record={r} onPress={open(r.dataType)} />)}
            {moves.map((d) => (
              <ValueRow key={d.type} icon={TYPE_ICON[d.type]} name={t(`type.${d.type}`)} shown={format.value(d.type, d.value, d.unit)} when={format.when(d.lastAt)} source={d} onPress={open(d.type)} />
            ))}
          </List>
        </Section>
      ) : null}
      {missing.length ? (
        <View style={{ gap: 12 }}>
          <Button kind="ghost" small text={t(showEmpty ? 'home.hideMissing' : 'home.showMissing', { n: missing.length })} onPress={() => setShowEmpty(!showEmpty)} />
          {showEmpty ? (
            <List>
              {missing.map((type) => {
                const form = FORM_FOR[type];
                return <EmptyRow key={type} icon={TYPE_ICON[type]} name={t(`type.${type}`)} why={t(form ? 'why.notEntered' : 'why.notConfirmed')} onPress={form ? () => setEntry({ form }) : undefined} />;
              })}
            </List>
          ) : null}
        </View>
      ) : null}
      <EntrySheet entry={entry} onClose={() => setEntry(null)} />
    </>
  );
}

function RecordRow({ record, onPress }: { record: HealthRecord; onPress?: () => void }) {
  const t = useT();
  const format = useFormat();
  const d = describe(record, t, format);
  return <ValueRow icon={TYPE_ICON[record.dataType]} name={d.name} shown={d.shown} when={format.when(record.measuredAt, record.timezone)} source={record} onPress={onPress} />;
}

/** การ์ดของสามเรื่องหลัก ขึ้นเฉพาะเรื่องที่มีค่า */
function Today3({ today }: { today: Today }) {
  const t = useT();
  const format = useFormat();
  const router = useRouter();
  const { heart, sleep } = today;
  const { steps } = today.movement;
  const latestHeart = today.latest.heart_rate;
  if (!heart && !sleep && !steps) return null;
  return (
    <View style={{ gap: 12 }}>
      {heart && latestHeart?.value != null ? (
        <CardButton label={`${t('type.heart_rate')} ${latestHeart.value} ${t('unit.bpm')}`} onPress={() => router.push('/heart-rate')}>
          <CardTop name={t('type.heart_rate')} source={latestHeart} when={format.when(latestHeart.measuredAt, latestHeart.timezone)} />
          <Value kind="display" shown={format.value('heart_rate', latestHeart.value, latestHeart.unit)} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text kind="caption" tone="text2">{`${t('common.lowest')} ${format.number(heart.min)}`}</Text>
            <Text kind="caption" tone="text2">{`${t('common.average')} ${format.number(heart.value)}`}</Text>
            <Text kind="caption" tone="text2">{`${t('common.highest')} ${format.number(heart.max)}`}</Text>
          </View>
        </CardButton>
      ) : null}
      {sleep ? (
        <CardButton label={`${t(sleep.minutesAsleep === null ? 'sleep.inBed' : 'sleep.asleep')} ${format.duration(sleep.minutesAsleep ?? sleep.minutesInBed)}`} onPress={() => router.push('/sleep')}>
          <CardTop name={t(sleep.minutesAsleep === null ? 'sleep.inBed' : 'sleep.asleep')} source={sleep.record} when={t('common.lastNight')} />
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <Value kind="display" shown={{ value: format.clockLength(sleep.minutesAsleep ?? sleep.minutesInBed), unit: t('unit.hour') }} />
            <Text kind="caption" tone="text2">{`${format.time(sleep.record.measuredAt, sleep.record.timezone)}–${format.time(sleep.record.measuredEndAt!, sleep.record.timezone)}`}</Text>
          </View>
        </CardButton>
      ) : null}
      {steps ? (
        <CardButton label={`${t('type.steps')} ${format.number(steps.value)}`} onPress={() => router.push('/activity')}>
          <CardTop name={t('type.steps')} source={steps} when={format.when(steps.lastAt)} />
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <Value kind="display" shown={{ value: format.number(steps.value), unit: t('unit.count') }} />
            <Text kind="caption" tone="text2">{t('activity.ofGoal', { goal: format.number(today.goals.steps) })}</Text>
          </View>
        </CardButton>
      ) : null}
    </View>
  );
}

function CardTop({ name, source, when }: { name: string; source: Source; when: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text kind="label" style={{ flex: 1 }}>{name}</Text>
      <OriginTag source={source} when={when} />
      <Icon name="chevron-right" size={18} tone="text3" />
    </View>
  );
}
