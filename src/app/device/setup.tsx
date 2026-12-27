// ค้นหา เลือก และเชื่อมสายรัดในโหมดตรวจสอบ ทุกข้อความมาจากสถานะจริงของบลูทูธ
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { useT } from '@/i18n';
import { band as commands, SCAN_SECONDS, useBand, useBluetoothAccess } from '@/queries/useDevice';
import { BandProblem, Checks, ConnectSteps, FoundList, Sweep } from '@/ui/BandParts';
import { BandPicture } from '@/ui/BandPicture';
import { Button } from '@/ui/Button';
import { InfoRow, List } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { NoBluetooth } from '@/ui/NoBluetooth';
import { Banner, Note } from '@/ui/Notice';
import { Screen, useGoBack } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Android 8 ถึง 11 ให้แอปค้นหาบลูทูธได้เมื่อมีสิทธิ์ตำแหน่ง */
const ASKS_LOCATION = Platform.OS === 'android' && Number(Platform.Version) < 31;

export default function DeviceSetupScreen() {
  const t = useT();
  const router = useRouter();
  const back = useGoBack();
  const band = useBand();
  useBluetoothAccess();
  const [started, setStarted] = useState(false);
  useEffect(() => () => void commands.stopSearch(), []);

  const search = async (everything = false) => {
    setStarted(true);
    await commands.search(everything);
  };
  const simulated = band.simulated ? <Banner icon="flask-conical" tone="mid" title={t('common.simulated')} /> : null;
  const heading = (title: string, body?: string) => (
    <View accessibilityLiveRegion="polite" style={{ gap: 8, alignItems: 'center' }}>
      <Text kind="title" heading align="center">{title}</Text>
      {body ? <Text tone="text2" align="center">{body}</Text> : null}
    </View>
  );

  if (band.connected) {
    return (
      <Screen
        title={t('setup.title')} center
        footer={
          <>
            {band.heart.status === 'ready' ? (
              <Button icon="heart-pulse" text={t('setup.measure')} onPress={async () => { router.replace('/device'); await commands.startHeart(); }} />
            ) : (
              <Button text={t('setup.seeResult')} onPress={() => router.replace('/device/diagnostics')} />
            )}
            <Button kind="secondary" text={t('common.done')} onPress={back} />
          </>
        }
      >
        {simulated}
        <View style={{ alignItems: 'center' }}><BandPicture width={196} /></View>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Icon name="circle-check" size={32} tone="good" />
          {heading(t('band.connected'), band.device?.name ?? t('band.unnamed'))}
        </View>
        {band.device?.pairedId || band.simulated ? null : <Banner icon="info" tone="text2" title={t('setup.notFamily')} body={t('setup.notFamilyWhy')} />}
        <Note text={t('device.inspectOnly')} />
      </Screen>
    );
  }
  if (band.connecting || (band.state === 'Lost' && band.retry)) {
    return (
      <Screen title={t('setup.title')} center footer={<Button kind="secondary" text={t('common.cancel')} onPress={commands.cancel} />}>
        {simulated}
        <View style={{ alignItems: 'center' }}><BandPicture width={196} /></View>
        {heading(t('band.connecting'), band.device?.name ?? undefined)}
        <ConnectSteps band={band} />
      </Screen>
    );
  }
  if (band.state === 'Scanning') {
    return (
      <Screen title={t('setup.title')} footer={<Button kind="secondary" icon="x" text={t('setup.stop')} onPress={commands.cancel} />}>
        {simulated}
        <View style={{ alignItems: 'center', paddingTop: 12 }}><Sweep size={band.found.length ? 132 : 196} /></View>
        {heading(t('band.searching'), t('setup.near', { n: SCAN_SECONDS }))}
        {band.found.length ? <FoundList found={band.found} onPick={(d) => commands.connect(d.id)} /> : null}
      </Screen>
    );
  }
  if (band.problem && (started || band.state === 'Lost')) {
    return (
      <Screen title={t('setup.title')} center>
        {simulated}
        <BandProblem band={band} onSearch={search} more={[{ text: t('setup.without'), kind: 'ghost', onPress: async () => { await commands.cancel(); back(); } }]} />
      </Screen>
    );
  }
  if (band.found.length && started) {
    return (
      <Screen
        title={t('setup.title')}
        footer={
          <>
            <Button kind="secondary" icon="refresh-cw" text={t('setup.searchAgain')} onPress={() => search(band.everything)} />
            {band.everything ? null : <Button kind="ghost" text={t('setup.everything')} onPress={() => search(true)} />}
          </>
        }
      >
        {simulated}
        {heading(t('setup.choose'), t(band.everything ? 'setup.showingAll' : 'setup.showingFamily'))}
        <FoundList found={band.found} onPick={(d) => commands.connect(d.id)} />
        <Note text={t('setup.notSeen')} />
      </Screen>
    );
  }
  // บอกตั้งแต่ก่อนกด ไม่ให้มีปุ่มค้นหาที่กดแล้วใช้ไม่ได้
  if (band.bluetooth === 'unsupported') {
    return (
      <Screen title={t('setup.title')} center>
        {simulated}
        <NoBluetooth />
        <Button kind="ghost" text={t('setup.without')} onPress={back} />
      </Screen>
    );
  }
  return (
    <Screen title={t('setup.title')} footer={<Button text={t('setup.search')} icon="bluetooth-searching" onPress={() => search()} />}>
      {simulated}
      <View style={{ alignItems: 'center', paddingTop: 12 }}><BandPicture width={196} /></View>
      {heading(t('setup.beforeTitle'), t('setup.beforeBody'))}
      <Checks />
      <List>
        <InfoRow icon="eye" name={t('setup.readOnly')} sub={t('setup.readOnlySub')} />
        <InfoRow icon="cloud-off" name={t('setup.noVendor')} sub={t('setup.noVendorSub')} />
        <InfoRow icon="hourglass" name={t('setup.noHealth')} sub={t('setup.noHealthSub')} />
      </List>
      <Note text={t(ASKS_LOCATION ? 'setup.askLocation' : 'setup.askBluetooth')} icon="lock" />
    </Screen>
  );
}
