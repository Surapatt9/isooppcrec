// โหมดตรวจสอบ: ดูว่าสายรัดเปิดช่องใดบ้าง โดยไม่เขียนอะไรลงเครื่องและไม่ตีความค่าที่ไม่มีเอกสารรองรับ
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useFormat, useT, type Translate } from '@/i18n';
import { band as commands, servicesAsked, useBand, useBluetoothAccess, useCapabilities, usePairedBands, type Band } from '@/queries/useDevice';
import { CHECKPOINTS, checkpointFound, shareDiagnostics, useDiagnostics, type DiagnosticEntry, type Diagnostics, type ExploredService, type GateResult } from '@/queries/useDiagnostics';
import { CapabilityRows } from '@/ui/BandParts';
import { Button, IconButton } from '@/ui/Button';
import { InfoRow, List, Section } from '@/ui/Card';
import { Segmented } from '@/ui/Choice';
import { FieldError } from '@/ui/Field';
import { Icon, type IconName } from '@/ui/Icon';
import { Banner, Note } from '@/ui/Notice';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { ReadFailed, Skeleton, StateView } from '@/ui/StateView';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';
import type { Tone } from '@/ui/tokens';

const TABS = ['overview', 'gatt', 'types', 'log'] as const;
const LOG_PAGE = 30;

export default function DiagnosticsScreen() {
  const t = useT();
  const router = useRouter();
  const band = useBand();
  useBluetoothAccess();
  const live = useDiagnostics();
  const paired = usePairedBands().data?.[0]?.id ?? null;
  const capabilities = useCapabilities(paired).data;
  const [tab, setTab] = useState<(typeof TABS)[number]>('overview');
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = band.state !== 'Idle' && band.state !== 'Lost';
  const { data } = live;
  return (
    <Screen
      title={t('diagnostics.title')} right={<IconButton icon="share" label={t('diagnostics.export')} onPress={() => setExporting(true)} />}
      footer={
        busy ? <Button kind="secondary" icon="square" text={t('diagnostics.stop')} onPress={commands.cancel} />
          : <Button icon="scan-search" text={t(data?.report ? 'diagnostics.again' : 'diagnostics.start')} onPress={() => router.push('/device/setup')} />
      }
    >
      {band.simulated ? <Banner icon="flask-conical" tone="mid" title={t('common.simulated')} /> : null}
      <Text tone="text2">{t('diagnostics.readOnly')}</Text>
      <Segmented label={t('diagnostics.title')} options={TABS.map((value) => ({ value, label: t(`diagnostics.tab.${value}`) }))} value={tab} onChange={setTab} />
      {live.failed ? <ReadFailed onRetry={live.reload} /> : null}
      {live.loading ? <Skeleton blocks={[{ height: 200 }, { height: 240 }]} /> : null}
      {data && tab === 'overview' ? <Overview band={band} data={data} /> : null}
      {data && tab === 'gatt' ? <Gatt data={data} /> : null}
      {tab === 'types' && capabilities ? (
        <>
          <Text kind="caption" tone="text2">{t('device.typesHow')}</Text>
          <CapabilityRows list={capabilities.list} />
        </>
      ) : null}
      {data && tab === 'log' ? <Log entries={data.log} /> : null}
      <Sheet open={exporting} title={t('diagnostics.export')} onClose={() => setExporting(false)}>
        {data?.report ? (
          <>
            <Text tone="text2">{t('diagnostics.fileHas')}</Text>
            <Note text={t('diagnostics.fileHides')} icon="shield-check" />
            {failed ? <FieldError text={t('export.failed')} /> : null}
            <Button icon="share" text={t('diagnostics.save')} onPress={async () => {
              setFailed(false);
              try {
                await shareDiagnostics(data);
                setExporting(false);
              } catch {
                setFailed(true);
              }
            }} />
          </>
        ) : (
          <StateView icon="circle-dashed" title={t('diagnostics.nothing')} body={t('diagnostics.nothingWhy')} />
        )}
      </Sheet>
    </Screen>
  );
}

const GATE_LOOK: Record<GateResult | 'waiting', [IconName, Tone]> = {
  passed: ['circle-check', 'good'], partial: ['triangle-alert', 'mid'], notFound: ['circle-x', 'low'], notChecked: ['circle-dashed', 'text2'], waiting: ['hourglass', 'text2'],
};

function Overview({ band, data }: { band: Band; data: Diagnostics }) {
  const t = useT();
  const c = useColors();
  const format = useFormat();
  // ด่าน 2–4 ต้องมี SDK คำตอบของผู้ผลิต และการเทียบกับ G Band แอปตัดสินเองไม่ได้
  const gates = [data.family, 'notChecked', 'waiting', 'notChecked'] as const;
  return (
    <>
      <List inset={16}>
        <InfoRow name={t('device.bluetooth')} value={t(band.bluetooth ? `bluetooth.${band.bluetooth}` : 'bluetooth.unknown')} />
        <InfoRow name={t('diagnostics.permission')} value={t(band.permission ? `permission.${band.permission}` : 'permission.undetermined')} />
        <InfoRow name={t('diagnostics.mode')} value={t('diagnostics.inspect')} />
        <InfoRow name={t('diagnostics.state')} value={t(`bandState.${band.state}`)} />
        <InfoRow name={t('diagnostics.last')} value={data.checkedAt ? format.when(data.checkedAt) : t('diagnostics.never')} />
      </List>
      <Section title={t('gate.title')}>
        <List inset={56}>
          {gates.map((result, i) => {
            const [icon, tone] = GATE_LOOK[result];
            return (
              <View key={i} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12 }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: c.text3, alignItems: 'center', justifyContent: 'center' }}><Text kind="caption" weight={600} tone="text2">{String(i + 1)}</Text></View>
                <Text kind="label" weight={400} style={{ flex: 1 }}>{t(`gate.${(i + 1) as 1 | 2 | 3 | 4}`)}</Text>
                <Icon name={icon} size={16} tone={tone} />
                <Text kind="caption" tone="text2">{t(`gate.${result}`)}</Text>
              </View>
            );
          })}
        </List>
        <Text kind="caption" tone="text2">{t('gate.need')}</Text>
      </Section>
    </>
  );
}

function Gatt({ data }: { data: Diagnostics }) {
  const t = useT();
  const { report } = data;
  return (
    <>
      <Section title={t('gatt.checkpoints')}>
        <List inset={16}>
          {CHECKPOINTS.map(({ key, uuid }) => {
            const found = checkpointFound(report, key);
            return (
              <InfoRow
                key={key} name={uuid} sub={t(`gatt.${key}`)}
                right={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Icon name={found ? 'circle-check' : found === null ? 'circle-dashed' : 'circle-x'} size={16} tone={found ? 'good' : 'text3'} />
                    <Text kind="caption" tone="text2">{t(found ? 'gatt.found' : found === null ? 'gate.notChecked' : 'gate.notFound')}</Text>
                  </View>
                }
              />
            );
          })}
        </List>
        <Text kind="caption" tone="text2">{t('gatt.source')}</Text>
        {servicesAsked === null ? null : <Note text={t('gatt.browserSees', { n: servicesAsked })} />}
      </Section>
      {report ? (
        <Section title={t('gatt.services', { n: report.services.length })}>
          <List inset={16}>
            <InfoRow name={t('gatt.name')} value={report.name ?? t('band.unnamed')} />
            {(['model', 'manufacturer', 'firmware', 'hardware', 'software'] as const).flatMap((f) => (report.info[f] ? [<InfoRow key={f} name={t(`gatt.info.${f}`)} value={report.info[f]} />] : []))}
            {report.info.battery === undefined ? null : <InfoRow name={t('device.battery')} value={`${report.info.battery}%`} />}
            {report.services.map((s, i) => <ServiceRow key={`${s.uuid}|${i}`} service={s} />)}
          </List>
        </Section>
      ) : (
        <Note text={t('gatt.willShow')} />
      )}
    </>
  );
}

function ServiceRow({ service }: { service: ExploredService }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const read = (r: ExploredService['characteristics'][number]['read']) => (r === null ? null : r.result === 'ok' ? t('gatt.read.ok', { n: r.bytes }) : t(`gatt.read.${r.result}`));
  return (
    <View>
      <Pressable
        onPress={() => setOpen(!open)} accessibilityRole="button" aria-expanded={open} accessibilityLabel={`Service ${service.uuid} ${t('gatt.characteristics', { n: service.characteristics.length })}`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 16, paddingVertical: 12, opacity: pressed ? 0.72 : 1 })}
      >
        <View style={{ flex: 1 }}>
          <Text kind="label" selectable>{service.uuid}</Text>
          <Text kind="caption" tone="text2">{t('gatt.characteristics', { n: service.characteristics.length })}</Text>
        </View>
        <Icon name={open ? 'minus' : 'plus'} size={18} tone="text3" />
      </Pressable>
      {open ? (
        <View style={{ gap: 12, paddingHorizontal: 16, paddingBottom: 16 }}>
          {service.characteristics.map((ch, i) => (
            <View key={`${ch.uuid}|${i}`} accessible>
              <Text kind="caption" weight={500} selectable>{ch.uuid}</Text>
              <Text kind="caption" tone="text2">{[ch.properties.map((p) => t(`gatt.property.${p}`)).join(', '), read(ch.read)].filter(Boolean).join(' · ')}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function logText(e: DiagnosticEntry, t: Translate): string {
  const d = e.detail as { from?: string; to?: string; count?: number; reason?: string | null };
  const state = (s?: string) => t(`bandState.${s}` as Parameters<Translate>[0]);
  switch (e.code) {
    case 'STATE': return `${state(d.from)} → ${state(d.to)}${d.reason ? ` (${d.reason})` : ''}`;
    case 'BAD_TRANSITION': return t('log.BAD_TRANSITION', { from: state(d.from), to: state(d.to) });
    case 'SCAN_FINISHED': return t('log.SCAN_FINISHED', { n: d.count ?? 0 });
    case 'SCAN_STARTED': case 'GATT_READ': return t(`log.${e.code}`);
    default: return t('log.FAILED', { reason: d.reason ?? e.code });
  }
}

function Log({ entries }: { entries: readonly DiagnosticEntry[] }) {
  const t = useT();
  const format = useFormat();
  const [errors, setErrors] = useState<'no' | 'yes'>('no');
  const [limit, setLimit] = useState(LOG_PAGE);
  const list = entries.filter((e) => (e.kind === 'error') === (errors === 'yes'));
  return (
    <>
      <Segmented label={t('diagnostics.tab.log')} options={[{ value: 'no', label: t('log.connection') }, { value: 'yes', label: t('log.errors') }]} value={errors} onChange={(v) => { setErrors(v); setLimit(LOG_PAGE); }} />
      {list.length ? (
        <List inset={16}>{list.slice(0, limit).map((e) => <InfoRow key={e.id} name={logText(e, t)} sub={format.when(e.at)} />)}</List>
      ) : (
        <StateView icon="scroll-text" title={t(errors === 'yes' ? 'log.noErrors' : 'log.empty')} body={t('log.emptyWhy')} />
      )}
      {list.length > limit ? <Button kind="ghost" small text={t('history.more')} onPress={() => setLimit(limit + LOG_PAGE)} /> : null}
      <Note text={t('log.kept')} icon="shield-check" />
    </>
  );
}
