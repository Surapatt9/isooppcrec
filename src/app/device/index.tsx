// สายรัดที่จำไว้ สถานะการเชื่อมต่อ และสิ่งที่ยืนยันแล้วว่าเครื่องส่งได้
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useFormat, useT } from '@/i18n';
import { band as commands, canOpenSettings, useBand, useBluetoothAccess, useCapabilities, usePairedBands, type Band, type StoredDevice } from '@/queries/useDevice';
import { useWebApp } from '@/queries/useWebApp';
import { bandStatus } from '@/ui/bandStatus';
import { CapabilityRows, ConnectSteps } from '@/ui/BandParts';
import { BandPicture } from '@/ui/BandPicture';
import { Button } from '@/ui/Button';
import { Card, InfoRow, LinkRow, List, NavRow, Section } from '@/ui/Card';
import { FieldError } from '@/ui/Field';
import { Icon } from '@/ui/Icon';
import { LINKS } from '@/ui/links';
import { LiveHeart } from '@/ui/LiveHeart';
import { NoBluetooth } from '@/ui/NoBluetooth';
import { Banner, Note } from '@/ui/Notice';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { ReadFailed } from '@/ui/StateView';
import { Text } from '@/ui/Text';

export default function DeviceScreen() {
  const t = useT();
  const router = useRouter();
  const band = useBand();
  useBluetoothAccess();
  const paired = usePairedBands();
  const known = paired.data?.[0] ?? null;
  const capabilities = useCapabilities(known?.id ?? null).data;
  const [sheet, setSheet] = useState<'types' | 'forget' | null>(null);
  const [failed, setFailed] = useState(false);
  const close = () => setSheet(null);
  const store = (useWebApp()?.ios ?? Platform.OS === 'ios') ? 'apple' : 'google';
  const types = capabilities ? t('device.confirmed', { n: capabilities.confirmed, total: capabilities.total }) : undefined;
  const diagnostics = <NavRow icon="scan-search" name={t('diagnostics.title')} sub={t('diagnostics.sub')} onPress={() => router.push('/device/diagnostics')} />;
  return (
    <Screen title={t('device.title')}>
      {band.simulated ? <Banner icon="flask-conical" tone="mid" title={t('common.simulated')} /> : null}
      {paired.failed ? <ReadFailed onRetry={paired.reload} /> : null}
      <Hero band={band} known={known} paired={paired.data ?? []} />
      <LiveHeart />
      {known || band.connected ? (
        <>
          <Readings band={band} known={known} />
          <List inset={16}>
            <InfoRow name={t('device.model')} value={band.device?.info.model ?? known?.modelName ?? known?.advertisedName ?? band.device?.name ?? t('device.notRead')} />
            <InfoRow name={t('device.firmware')} value={band.device?.info.firmware ?? known?.firmwareVersion ?? t('device.notRead')} />
            <NavRow name={t('device.types')} sub={types} onPress={() => setSheet('types')} />
            <NavRow name={t('diagnostics.title')} sub={t('diagnostics.sub')} onPress={() => router.push('/device/diagnostics')} />
            {known ? <NavRow danger chevron={false} name={t('device.forget')} onPress={() => setSheet('forget')} /> : null}
          </List>
        </>
      ) : (
        <>
          <List>
            <InfoRow icon="bluetooth" name={t('device.bluetooth')} right={<BluetoothState band={band} />} />
            {diagnostics}
          </List>
          {capabilities ? (
            <Section title={t('device.types')}>
              <Card style={{ gap: 12 }}>
                <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Text kind="display">{String(capabilities.confirmed)}</Text>
                  <View style={{ flex: 1 }}>
                    <Text kind="label">{t('device.confirmedTypes')}</Text>
                    <Text kind="caption" tone="text2">{t('device.ofTypes', { n: capabilities.total })}</Text>
                  </View>
                </View>
                <Text kind="caption" tone="text2">{t('device.neverShown')}</Text>
                <Button small kind="secondary" text={t('device.seeTypes')} onPress={() => setSheet('types')} />
              </Card>
            </Section>
          ) : null}
        </>
      )}
      <Section title={t('link.apps')}>
        <List>
          <LinkRow icon="watch" name={t('link.gBand')} sub={t('link.gBandSub')} url={LINKS.gBand[store]} />
          <LinkRow icon="scan-search" name={t('link.nrf')} sub={t('link.nrfSub')} url={LINKS.nrfConnect[store]} />
        </List>
      </Section>
      <Sheet open={sheet === 'types'} title={t('device.typesTitle')} onClose={close}>
        <Text kind="caption" tone="text2">{t('device.typesHow')}</Text>
        <CapabilityRows list={capabilities?.list ?? []} />
      </Sheet>
      <Sheet open={sheet === 'forget' && !!known} title={t('device.forgetTitle')} onClose={close}>
        <Text tone="text2">{t('device.forgetWhat')}</Text>
        {failed ? <FieldError text={t('state.saveFailed')} /> : null}
        <Button kind="danger" text={t('device.forget')} onPress={async () => {
          try {
            await commands.forget(known!.id);
            close();
          } catch {
            setFailed(true);
          }
        }} />
        <Button kind="secondary" text={t('common.cancel')} onPress={close} />
      </Sheet>
    </Screen>
  );
}

function BluetoothState({ band }: { band: Band }) {
  const t = useT();
  const on = band.bluetooth === 'on';
  const asked = band.permission === 'granted';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {asked && on ? <Icon name="circle-check" size={16} tone="good" /> : null}
      <Text kind="label" weight={500}>{t(band.permission === 'denied' || band.permission === 'blocked' ? 'bluetooth.denied' : !asked || !band.bluetooth ? 'bluetooth.askLater' : `bluetooth.${band.bluetooth}`)}</Text>
    </View>
  );
}

function Hero({ band, known, paired }: { band: Band; known: StoredDevice | null; paired: readonly StoredDevice[] }) {
  const t = useT();
  const router = useRouter();
  const status = bandStatus(band, paired, t);
  const find = <Button text={t('setup.search')} icon="bluetooth-searching" onPress={() => router.push('/device/setup')} />;
  const lost = band.state === 'Lost';
  const { retry } = band;
  const name = band.device?.name ?? known?.advertisedName ?? 'LOOP';
  const title = band.connected || (known && !lost) ? name : lost ? t('band.lost') : t('band.none');
  const sub = lost
    ? retry ? (retry.secondsLeft === null ? t('retry.now', { round: retry.round, rounds: retry.rounds }) : t('retry.waiting', { round: retry.round, rounds: retry.rounds, n: retry.secondsLeft })) : t('retry.stopped')
    : known || band.connected ? status.title : t('setup.before');
  return (
    <View style={{ gap: 20 }}>
      <View style={{ alignItems: 'center', paddingTop: 12 }}><BandPicture width={known ? 196 : 232} /></View>
      <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: 4 }}>
        <Text kind="title" heading align="center">{title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {known || band.connected ? <Icon name={band.connected ? 'bluetooth' : lost ? 'unplug' : 'bluetooth-off'} size={18} tone={band.connected ? 'good' : 'text2'} /> : null}
          <Text tone="text2" align="center" style={{ flexShrink: 1 }}>{sub}</Text>
        </View>
      </View>
      {band.connecting ? <ConnectSteps band={band} /> : null}
      {band.problem && !band.connecting && known && !retry ? <Banner title={t(`problem.${band.problem.code}`)} body={t(`problem.${band.problem.code}How`)} /> : null}
      <View style={{ gap: 12 }}>
        {band.connected ? (
          <>
            <Note text={t('device.inspectOnly')} />
            <Button kind="secondary" icon="unplug" text={t('device.disconnect')} onPress={commands.cancel} />
          </>
        ) : retry ? (
          <Button kind="secondary" text={t('retry.stop')} onPress={commands.stopRetry} />
        ) : band.connecting ? (
          <Button kind="secondary" text={t('common.cancel')} onPress={commands.cancel} />
        ) : known && band.bluetooth !== 'unsupported' ? (
          <>
            <Button text={t('device.reconnect')} icon="bluetooth" onPress={() => commands.reconnect(known)} />
            {band.problem?.remedy === 'openSettings' && canOpenSettings ? <Button kind="secondary" text={t('setup.openSettings')} onPress={commands.openSettings} /> : null}
            {band.problem?.remedy === 'search' ? <Button kind="secondary" text={t('setup.search')} onPress={() => router.push('/device/setup')} /> : null}
          </>
        ) : band.bluetooth === 'unsupported' ? (
          <NoBluetooth />
        ) : (
          find
        )}
      </View>
    </View>
  );
}

/** แบตเตอรี่ที่จำไว้เป็นค่าของครั้งก่อน จึงบอกว่าไม่ใช่ค่าปัจจุบัน */
function Readings({ band, known }: { band: Band; known: StoredDevice | null }) {
  const t = useT();
  const format = useFormat();
  const live = band.connected ? band.device : null;
  const battery = live?.info.battery ?? known?.lastBatteryPercent ?? null;
  const cells = [
    { name: t('device.battery'), value: battery === null ? '–' : format.number(battery), unit: battery === null ? '' : '%', sub: battery === null ? t('device.notRead') : live?.info.battery === undefined ? t('device.lastTime') : t('device.nowRead') },
    { name: t('device.signal'), value: live?.rssi == null ? '–' : format.number(live.rssi), unit: live?.rssi == null ? '' : 'dBm', sub: t(live ? 'device.nowRead' : 'device.noSignal') },
  ];
  return (
    <Card style={{ flexDirection: 'row' }}>
      {cells.map((c) => (
        <View key={c.name} accessible style={{ flex: 1, gap: 2 }}>
          <Text kind="caption" tone="text2">{c.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}><Text kind="value">{c.value}</Text><Text kind="caption" tone="text2">{c.unit}</Text></View>
          <Text kind="caption" tone="text3">{c.sub}</Text>
        </View>
      ))}
    </Card>
  );
}
