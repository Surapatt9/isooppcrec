// ภาพรวมสุขภาพ: ทุกหมวดในหน้าเดียว แต่ละแถวบอกที่มาและเวลา ชนิดที่ยังไม่มีบอกเหตุผล
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';

import type { DataType } from '@/engine/record';
import { useFormat, useT, type TextKey } from '@/i18n';
import { describe } from '@/i18n/describe';
import { useTodayDate } from '@/queries/useLive';
import { useToday, type LatestType, type Today } from '@/queries/useToday';
import { IconButton } from '@/ui/Button';
import { List, Section } from '@/ui/Card';
import { EntrySheet, type Entry } from '@/ui/forms/EntrySheet';
import { QuickEntry } from '@/ui/forms/QuickEntry';
import { Screen } from '@/ui/Screen';
import { ReadFailed, Skeleton } from '@/ui/StateView';
import { FORM_FOR, PAGE_OF, TYPE_ICON } from '@/ui/typeLook';
import { EmptyRow, ValueRow } from '@/ui/ValueRow';

const GROUPS: readonly [TextKey, readonly (LatestType | 'steps')[]][] = [
  ['health.heart', ['heart_rate', 'resting_heart_rate', 'blood_pressure']],
  ['health.restAndMove', ['sleep_session', 'steps', 'workout']],
  ['health.body', ['blood_glucose', 'weight', 'body_fat']],
];
/** แสดงในหมวดของตัวเองเมื่อมีค่าแล้ว ก่อนหน้านั้นอยู่ในกลุ่มที่ยังไม่มีข้อมูล */
const OTHERS = ['hrv', 'spo2', 'stress_vendor_score', 'respiratory_rate', 'skin_temperature'] as const satisfies readonly LatestType[];

export default function HealthScreen() {
  const t = useT();
  const router = useRouter();
  const today = useToday(useTodayDate());
  const [adding, setAdding] = useState(false);
  const [entry, setEntry] = useState<Entry | null>(null);
  const { data } = today;
  const missing = data ? OTHERS.filter((type) => !data.latest[type]) : [];
  const others = data ? OTHERS.filter((type) => data.latest[type]) : [];
  const row = (type: LatestType | 'steps') => <TypeRow key={type} type={type} today={data!} onAdd={setEntry} />;
  return (
    <Screen root title={t('tab.health')} right={<IconButton icon="plus" label={t('entry.title')} onPress={() => setAdding(true)} />}>
      {today.failed ? <ReadFailed onRetry={today.reload} /> : null}
      {today.loading ? <Skeleton blocks={[{ height: 200 }, { height: 200 }, { height: 200 }]} /> : null}
      {data ? (
        <>
          {GROUPS.map(([title, types]) => <Section key={title} title={t(title)}><List>{types.map(row)}</List></Section>)}
          {others.length ? <Section title={t('health.others')}><List>{others.map(row)}</List></Section> : null}
          {missing.length ? (
            <Section title={t('health.noDataYet')} action={{ text: t('health.checkBand'), onPress: () => router.push('/device/diagnostics') }}>
              <List>{missing.map((type) => <EmptyRow key={type} icon={TYPE_ICON[type]} name={t(`type.${type}`)} why={t('why.notConfirmed')} />)}</List>
            </Section>
          ) : null}
        </>
      ) : null}
      <QuickEntry open={adding} onClose={() => setAdding(false)} />
      <EntrySheet entry={entry} onClose={() => setEntry(null)} />
    </Screen>
  );
}

function TypeRow({ type, today, onAdd }: { type: LatestType | 'steps'; today: Today; onAdd: (entry: Entry) => void }): ReactNode {
  const t = useT();
  const format = useFormat();
  const router = useRouter();
  const page = PAGE_OF[type as DataType];
  const open = page ? () => router.push(page) : undefined;
  if (type === 'steps') {
    const { steps } = today.movement;
    return steps ? (
      <ValueRow icon="footprints" name={t('type.steps')} shown={format.value('steps', steps.value, steps.unit)} when={format.when(steps.lastAt)} source={steps} onPress={open} />
    ) : (
      <EmptyRow icon="footprints" name={t('type.steps')} why={t('why.notConfirmed')} onPress={open} />
    );
  }
  const record = today.latest[type];
  if (record) {
    const d = describe(record, t, format);
    return <ValueRow icon={TYPE_ICON[type]} name={d.name} shown={d.shown} when={format.when(record.measuredAt, record.timezone)} source={record} onPress={open} />;
  }
  const form = FORM_FOR[type];
  // ความดันยังไม่มีหน้าของตัวเอง แถวว่างจึงเปิดแบบบันทึกทันที ชนิดอื่นมีหน้าที่อธิบายเพิ่ม
  const press = type === 'blood_pressure' ? () => onAdd({ form: 'pressure' }) : open;
  return <EmptyRow icon={TYPE_ICON[type]} name={t(`type.${type}`)} why={t(type === 'blood_pressure' ? 'why.pressure' : form ? 'why.notEntered' : 'why.notConfirmed')} onPress={press} />;
}
