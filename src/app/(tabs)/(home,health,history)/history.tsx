// ประวัติทุกหมวด: กราฟตามช่วง เทียบสองช่วง ค้นหา แก้ไขค่าที่กรอกเอง และส่งออก
import { useLocalSearchParams, useSegments } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { Pressable, View } from 'react-native';

import { BarChart } from '@/charts/BarChart';
import { ChartTable } from '@/charts/ChartTable';
import { TrendChart } from '@/charts/TrendChart';
import { addDays, daysBetween, type LocalDay } from '@/engine/time';
import { useFormat, useT, type Shown } from '@/i18n';
import {
  isBar, SHOWN_HITS, typeOf, useCategories, useHistoryList, useHistorySearch, useHistorySeries,
  type Category, type Grain, type HistoryChoice, type HistorySeries, type Kind, type Measure, type Origin, type PeriodValue,
} from '@/queries/useHistory';
import { useTodayDate } from '@/queries/useLive';
import { Button, IconButton } from '@/ui/Button';
import { List } from '@/ui/Card';
import { Chips } from '@/ui/Choice';
import { Field } from '@/ui/Field';
import { EntrySheet, type Entry } from '@/ui/forms/EntrySheet';
import { ExportSheet } from '@/ui/forms/ExportSheet';
import { QuickEntry } from '@/ui/forms/QuickEntry';
import { Icon } from '@/ui/Icon';
import { Note } from '@/ui/Notice';
import { Readout, Stats } from '@/ui/PageHead';
import { RecordRow } from '@/ui/RecordRow';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { ReadFailed, Skeleton, StateView } from '@/ui/StateView';
import { StepperRow } from '@/ui/Stepper';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';
import { radius } from '@/ui/tokens';
import { FORM_FOR, KIND_ICON } from '@/ui/typeLook';

const GRAINS = ['day', 'week', 'month', 'quarter', 'year', 'custom'] as const;
const PAGE = 8;

export default function HistoryScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ kind?: string }>();
  // หน้าแรกของแท็บประวัติไม่มีปุ่มกลับ แต่ถ้าเปิดมาจากหน้าอื่นต้องกลับได้
  const root = (useSegments() as string[]).includes('(history)');
  const categories = useCategories();
  const [picked, setPicked] = useState<Kind | null>(null);
  const [picking, setPicking] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [text, setText] = useState('');
  const [entry, setEntry] = useState<Entry | null>(null);
  const list = categories.data ?? [];
  const wanted = picked ?? params.kind;
  const category = list.find((c) => c.kind === wanted) ?? list.find((c) => c.records > 0) ?? list[0];
  return (
    <Screen
      root={root} title={t('tab.history')} gap={20}
      right={<IconButton icon="share" label={t('export.title')} onPress={() => setExporting(true)} />}
    >
      {categories.failed ? <ReadFailed onRetry={categories.reload} /> : null}
      {categories.loading ? <Skeleton blocks={[{ height: 52 }, { height: 64 }, { height: 200 }]} /> : null}
      {category ? (
        <>
          <Field label={t('history.search')} kind="search" value={text} onChange={setText} placeholder={t('history.searchHint')} />
          {text.trim() ? (
            <Hits text={text} onEdit={setEntry} />
          ) : (
            <>
              <Pressable
                onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={`${t('history.pick')} ${t(`kind.${category.kind}`)}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, opacity: pressed ? 0.72 : 1 })}
              >
                <Text kind="title">{t(`kind.${category.kind}`)}</Text>
                <Icon name="chevron-down" size={24} />
                <View style={{ flex: 1 }} />
                <Text kind="caption" tone="text2">{t('history.categories', { n: list.length })}</Text>
              </Pressable>
              <OneCategory key={category.kind} category={category} onEntry={setEntry} />
            </>
          )}
          <Sheet open={picking} title={t('history.pick')} onClose={() => setPicking(false)}>
            <CategoryGrid list={list} value={category.kind} onPick={(kind) => { setPicked(kind); setPicking(false); }} />
          </Sheet>
          <ExportSheet open={exporting} kind={category.kind} onClose={() => setExporting(false)} />
        </>
      ) : null}
      <EntrySheet entry={entry} onClose={() => setEntry(null)} />
    </Screen>
  );
}

function CategoryGrid({ list, value, onPick }: { list: readonly Category[]; value: Kind; onPick: (kind: Kind) => void }) {
  const c = useColors();
  const t = useT();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {list.map(({ kind, records }) => {
        const on = kind === value;
        return (
          <Pressable
            key={kind} onPress={() => onPick(kind)} accessibilityRole="radio" aria-checked={on}
            accessibilityLabel={`${t(`kind.${kind}`)} ${t('common.items', { n: records })}`}
            style={{ flexBasis: '47%', flexGrow: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.control, backgroundColor: on ? c.action : c.surface3 }}
          >
            <Icon name={KIND_ICON[kind]} size={20} tone={on ? 'onAction' : 'text2'} />
            <View style={{ flex: 1 }}>
              <Text kind="support" weight={500} tone={on ? 'onAction' : 'text'}>{t(`kind.${kind}`)}</Text>
              <Text kind="micro" tone={on ? 'onAction' : 'text3'}>{t('common.items', { n: records })}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const isGlucose = (m: Measure) => typeOf(m) === 'blood_glucose';

function useMeasureText() {
  const t = useT();
  const format = useFormat();
  const name = (m: Measure) =>
    m === 'asleep' ? t('sleep.asleep') : m === 'in_bed' ? t('sleep.inBed') : m === 'workout_minutes' ? t('type.workout')
      : m === 'systolic' ? t('pressure.upperShort') : m === 'diastolic' ? t('pressure.lowerShort')
        : m === 'glucose_before' ? t('glucose.group.before') : m === 'glucose_after' ? t('glucose.group.after') : m === 'glucose_other' ? t('glucose.group.other') : t(`type.${typeOf(m)}`);
  // ค่าในกราฟเป็นหน่วยที่เก็บ ยกเว้นน้ำตาลซึ่งแปลงมาแล้ว
  const unitOf = (m: Measure): string => (isGlucose(m) ? format.convert('blood_glucose', 1, 'mg/dL').unit : UNITS[m]);
  const text = (m: Measure, value: number): Shown =>
    m === 'asleep' || m === 'in_bed' ? { value: format.clockLength(value), unit: t('unit.hour') }
      : UNITS[m] === 'min' ? { value: format.number(value), unit: t('unit.min') }
        : isGlucose(m) ? { value: format.number(value, unitOf(m) === 'mmol/L' ? 1 : 0), unit: unitOf(m) }
          : format.value(typeOf(m), value, unitOf(m));
  /** ค่าบนแกนตั้ง การนอนเป็นชั่วโมง */
  const axis = (m: Measure, value: number): number =>
    m === 'asleep' || m === 'in_bed' ? value / 60 : isGlucose(m) ? value : format.convert(typeOf(m), value, unitOf(m)).value;
  /** ผลต่างของตัวเลขที่ผู้ใช้เห็น ไม่ใช่ของค่าก่อนปัด 99 กับ 96 จึงต่างกัน 3 เสมอ */
  const change = (m: Measure, now: number, before: number): { more: boolean; shown: Shown } | null => {
    const minutes = UNITS[m] === 'min';
    const { digits } = minutes || isGlucose(m) ? { digits: !minutes && unitOf(m) === 'mmol/L' ? 1 : 0 } : format.convert(typeOf(m), now, unitOf(m));
    const seen = (v: number) => Number((minutes ? v : axis(m, v)).toFixed(digits));
    const by = Number((seen(now) - seen(before)).toFixed(digits));
    if (!by) return null;
    const size = Math.abs(by);
    return { more: by > 0, shown: minutes ? { value: format.duration(size), unit: '' } : { value: format.number(size, digits), unit: text(m, now).unit } };
  };
  return { name, text, axis, change };
}
const UNITS: Record<Measure, string> = {
  heart_rate: 'bpm', resting_heart_rate: 'bpm', hrv: 'ms', asleep: 'min', in_bed: 'min', workout_minutes: 'min', steps: 'count', distance: 'm',
  active_minutes: 'min', active_calories: 'kcal', total_calories: 'kcal', weight: 'kg', body_fat: '%', muscle_mass: 'kg', glucose_before: 'mg/dL', glucose_after: 'mg/dL', glucose_other: 'mg/dL',
  systolic: 'mmHg', diastolic: 'mmHg', spo2: '%', respiratory_rate: 'breaths/min', skin_temperature: '°C', body_temperature: '°C',
  health_score: 'score', recovery_score: 'score', sleep_score: 'score',
};

function OneCategory({ category, onEntry }: { category: Category; onEntry: (entry: Entry) => void }) {
  const t = useT();
  const today = useTodayDate();
  const text = useMeasureText();
  const [measure, setMeasure] = useState<Measure | undefined>(category.measures[0]);
  const [grain, setGrain] = useState<Grain | 'custom'>('day');
  const [custom, setCustom] = useState({ from: addDays(today, -29), to: today });
  const [setting, setSetting] = useState(false);
  const [compare, setCompare] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const form = category.kind === 'sleep' ? 'sleep' : category.kind === 'activity' ? 'workout' : category.kind === 'glucose' ? 'glucose' : category.kind === 'body' ? 'body' : category.kind === 'pressure' ? 'pressure' : null;
  if (!category.records) {
    return (
      <>
        <StateView
          icon={KIND_ICON[category.kind]} title={t('history.none')} body={t(category.kind === 'pressure' ? 'history.nonePressure' : 'history.noneWhy')}
          actions={[{ text: form ? t(`entry.new.${form}`) : t('entry.title'), icon: 'plus', onPress: () => (form ? onEntry({ form }) : setAdding(true)) }]}
        />
        <QuickEntry open={adding} onClose={() => setAdding(false)} />
      </>
    );
  }
  return (
    <>
      {category.measures.length > 1 && measure ? (
        <Chips scroll label={t('history.measure')} options={category.measures.map((m) => ({ value: m, label: text.name(m) }))} value={measure} onChange={setMeasure} />
      ) : null}
      {measure ? (
        <>
          <Chips
            label={t('chart.period')} options={GRAINS.map((g) => ({ value: g, label: t(`grain.${g}`) }))} value={grain}
            onChange={(g) => { setGrain(g); setCompare(null); if (g === 'custom') setSetting(true); }}
          />
          <Series
            choice={{ measure, grain, today, custom, compare }}
            onCompare={setCompare} onRange={grain === 'custom' ? () => setSetting(true) : undefined}
          />
          <RangeSheet key={String(setting)} open={setting} value={custom} today={today} onClose={() => setSetting(false)} onChange={(range) => { setCustom(range); setSetting(false); }} />
        </>
      ) : null}
      <Records kind={category.kind} onEntry={onEntry} />
    </>
  );
}

function Series({ choice, onCompare, onRange }: { choice: HistoryChoice; onCompare: (shift: number | null) => void; onRange?: () => void }) {
  const t = useT();
  const live = useHistorySeries(choice);
  if (live.failed) return <ReadFailed onRetry={live.reload} />;
  if (!live.data) return <Skeleton blocks={[{ height: 64 }, { height: 200 }]} />;
  const { data } = live;
  return (
    <View style={{ gap: 16 }}>
      <PeriodChart key={`${data.measure}|${data.grain}|${data.now[0]!.from}`} data={data} />
      {onRange ? <Button small kind="secondary" text={t('history.changeRange')} icon="calendar-days" onPress={onRange} /> : null}
      <Button kind="secondary" icon="git-compare" text={t(choice.compare === null ? 'history.compare' : 'history.stopCompare')} onPress={() => onCompare(choice.compare === null ? 0 : null)} />
      {choice.compare !== null && data.before ? <Compared data={data} shift={choice.compare} onShift={onCompare} /> : null}
    </View>
  );
}

function usePeriodName() {
  const format = useFormat();
  const { month, day, nameOfDay } = format;
  const long = (p: { from: LocalDay; to: LocalDay }, grain: HistorySeries['grain']) =>
    p.from === p.to ? nameOfDay(p.from) : grain === 'month' ? month(p.from) : grain === 'year' ? String(format.yearOf(Number(p.from.slice(0, 4)))) : grain === 'quarter' ? `${month(p.from, false)}–${month(p.to)}` : `${day(p.from)}–${day(p.to, 'medium')}`;
  const short = (p: { from: LocalDay }, grain: HistorySeries['grain']) => (grain === 'month' || grain === 'quarter' ? month(p.from, false) : grain === 'year' ? String(format.yearOf(Number(p.from.slice(0, 4)))) : day(p.from));
  return { long, short };
}

function PeriodChart({ data }: { data: HistorySeries }) {
  const t = useT();
  const m = useMeasureText();
  const names = usePeriodName();
  const { measure, grain, now, total } = data;
  const lastWithValue = now.findLastIndex((p) => p.value !== null);
  const [selected, setSelected] = useState(lastWithValue);
  const [at, setAt] = useState<number | null>(null);
  const title = m.name(measure);
  if (!total) return <Note text={t('history.noneInRange')} icon="circle-dashed" />;
  const line = !isBar(measure);
  // เส้นมีเฉพาะจุดที่มีค่า ส่วนแท่งมีทุกช่องเพื่อให้เห็นช่องที่ว่าง
  const dots = now.flatMap((p, i) => (p.value === null ? [] : [{ i, value: p.value }]));
  const shown = line ? now[dots[at ?? dots.length - 1]!.i]! : now[selected]!;
  const caption = `${names.long(shown, grain)} · ${shown.value === null ? t('common.noData') : shown.from === shown.to ? title : t('history.averageOf', { name: title, n: shown.days })}`;
  const describe = (p: PeriodValue) => `${names.long(p, grain)} ${p.value === null ? t('common.noData') : `${m.text(measure, p.value).value} ${m.text(measure, p.value).unit}`}`;
  const showY = (v: number) => (v >= 1000 ? `${v / 1000}k` : String(Number(v.toFixed(1))));
  const tone = typeOf(measure) === 'sleep_session' ? 'sleep' : 'activity';
  return (
    <View style={{ gap: 16 }}>
      <Readout shown={shown.value === null ? { value: '–', unit: '' } : m.text(measure, shown.value)} caption={caption} />
      {line ? (
        <TrendChart
          label={title} points={dots.map((d) => ({ at: d.i, value: m.axis(measure, d.value) }))} from={0} to={Math.max(1, now.length - 1)} breakAfter={measure === 'weight' || measure === 'body_fat' ? 14 : 1}
          ticks={[...new Set([0, Math.floor((now.length - 1) / 2), now.length - 1])].map((i) => ({ at: i, label: names.short(now[i]!, grain) }))}
          showY={showY} describe={(i) => describe(now[dots[i]!.i]!)} selected={at} onSelect={setAt}
        />
      ) : (
        <BarChart label={title} tone={tone} bars={now.map((p) => ({ value: p.value === null ? null : m.axis(measure, p.value), label: names.short(p, grain) }))} showY={showY} describe={(i) => describe(now[i]!)} selected={selected} onSelect={setSelected} />
      )}
      <Stats items={[
        { name: t('common.average'), shown: m.text(measure, total.average) },
        { name: t('common.lowest'), shown: m.text(measure, total.min) },
        { name: t('common.highest'), shown: m.text(measure, total.max) },
      ]} />
      <ChartTable columns={[t('chart.day'), title]} rows={[...now].reverse().filter((p) => p.value !== null).map((p) => [names.long(p, grain), `${m.text(measure, p.value!).value} ${m.text(measure, p.value!).unit}`])} />
    </View>
  );
}

function Compared({ data, shift, onShift }: { data: HistorySeries; shift: number; onShift: (shift: number) => void }) {
  const t = useT();
  const m = useMeasureText();
  const names = usePeriodName();
  const format = useFormat();
  const whole = (list: readonly PeriodValue[]) => names.long({ from: list[0]!.from, to: list.at(-1)!.to }, 'custom');
  const { measure, total, totalBefore, enough } = data;
  const text = (v: number | undefined) => (v === undefined ? { value: '–', unit: '' } : m.text(measure, v));
  const change = enough ? m.change(measure, total!.average, totalBefore!.average) : null;
  const step = daysBetween(data.now[0]!.from, data.now.at(-1)!.to) + 1 > 60 ? 30 : 7;
  return (
    <View style={{ gap: 16 }}>
      <Stats items={[
        { name: whole(data.now), shown: text(total?.average) },
        { name: whole(data.before!), shown: text(totalBefore?.average) },
      ]} />
      <Text kind="support" tone="text2">
        {!enough
          ? t(totalBefore ? 'compare.notEnough' : 'compare.noneBefore')
          : change ? t(change.more ? 'compare.upShort' : 'compare.downShort', { change: change.shown.value, unit: change.shown.unit }).trim() : t('compare.sameShort')}
      </Text>
      <StepperRow what={t('compare.shift')} value={-shift} min={-365} max={0} step={step} show={(v) => (v === 0 ? t('compare.next') : t('compare.daysBack', { n: format.number(-v) }))} onChange={(v) => onShift(-v)} />
    </View>
  );
}

function RangeSheet({ open, value, today, onChange, onClose }: { open: boolean; value: { from: LocalDay; to: LocalDay }; today: LocalDay; onChange: (range: { from: LocalDay; to: LocalDay }) => void; onClose: () => void }) {
  const t = useT();
  const format = useFormat();
  const [from, setFrom] = useState(daysBetween(today, value.from));
  const [to, setTo] = useState(daysBetween(today, value.to));
  const show = (shift: number) => format.day(addDays(today, shift), 'medium');
  return (
    <Sheet open={open} title={t('history.range')} onClose={onClose}>
      <Chips label={t('history.quickRange')} options={[14, 30, 90, 180, 365].map((n) => ({ value: n, label: t('common.days', { n }) }))} value={to - from + 1} onChange={(n) => setFrom(to - n + 1)} />
      <StepperRow what={t('common.from')} value={from} min={-3650} max={to} step={1} show={show} onChange={setFrom} />
      <StepperRow what={t('common.to')} value={to} min={from} max={0} step={1} show={show} onChange={setTo} />
      <Button text={t('history.seeRange')} onPress={() => onChange({ from: addDays(today, from), to: addDays(today, to) })} />
    </Sheet>
  );
}

function Records({ kind, onEntry }: { kind: Kind; onEntry: (entry: Entry) => void }) {
  const t = useT();
  const [origin, setOrigin] = useState<Origin | 'all'>('all');
  const [limit, setLimit] = useState(PAGE);
  const live = useHistoryList(kind, origin, limit);
  if (live.failed) return <ReadFailed onRetry={live.reload} />;
  if (!live.data) return null;
  const { records, more, origins } = live.data;
  return (
    <View style={{ gap: 12 }}>
      <Text kind="heading" heading>{t('history.records')}</Text>
      {origins.length > 1 ? (
        <Chips scroll label={t('history.source')} value={origin} onChange={(o) => { setOrigin(o); setLimit(PAGE); }} options={[{ value: 'all', label: t('history.allSources') }, ...origins.map((o) => ({ value: o, label: t(`origin.${o}`) }))]} />
      ) : null}
      {records.length ? <List inset={16}>{records.map((r) => <RecordRow key={r.id} record={r} onEdit={onEntry} />)}</List> : <Text kind="support" tone="text2">{t('history.noneFromSource')}</Text>}
      {more ? <Button kind="ghost" small text={t('history.more')} onPress={() => setLimit(limit + PAGE)} /> : null}
      {records.some((r) => r.origin === 'manual' && FORM_FOR[r.dataType]) ? <Text kind="caption" tone="text3">{t('history.tapToEdit')}</Text> : null}
    </View>
  );
}

function Hits({ text, onEdit }: { text: string; onEdit: (entry: Entry) => void }) {
  const t = useT();
  const format = useFormat();
  const live = useHistorySearch(useDeferredValue(text), t, format);
  if (live.failed) return <ReadFailed onRetry={live.reload} />;
  if (!live.data) return <Skeleton blocks={[{ height: 200 }]} />;
  const { hits, total } = live.data;
  if (!hits.length) return <StateView icon="search" title={t('history.noHits')} body={t('history.noHitsWhy')} />;
  return (
    <View style={{ gap: 12 }}>
      <Text kind="caption" tone="text2">{t(total > SHOWN_HITS ? 'history.hitsMany' : 'history.hits', { n: format.number(total), shown: SHOWN_HITS })}</Text>
      <List inset={16}>{hits.map((r) => <RecordRow key={r.id} record={r} onEdit={onEdit} />)}</List>
    </View>
  );
}
