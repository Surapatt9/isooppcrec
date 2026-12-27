// เบราว์เซอร์นี้หรือเครื่องนี้ใช้บลูทูธไม่ได้ บอกทางที่ไปต่อได้ตามเครื่องที่ใช้อยู่
import { View } from 'react-native';

import { useT } from '@/i18n';
import { useWebApp, webApp } from '@/queries/useWebApp';
import { Button } from './Button';
import { LinkRow, List } from './Card';
import { LINKS } from './links';
import { Banner, showSnack } from './Notice';
import { Text } from './Text';

export function NoBluetooth() {
  const t = useT();
  const web = useWebApp();
  if (!web) return <Banner icon="bluetooth-off" tone="text2" title={t('problem.bluetoothUnsupported')} body={t('problem.bluetoothUnsupportedHow')} />;
  return (
    <View style={{ gap: 16 }}>
      <Banner icon="bluetooth-off" tone="text2" title={t('problem.bluetoothUnsupported')} body={t(web.ios ? 'noBluetooth.ios' : 'noBluetooth.other')} />
      {web.ios ? (
        <>
          <Text kind="support" tone="text2">{t('noBluetooth.iosHow')}</Text>
          <List><LinkRow icon="globe" name={t('link.bluefy')} sub={t('link.bluefySub')} url={LINKS.bluefy} /></List>
        </>
      ) : null}
      <Button kind="secondary" icon="link-2" text={t('noBluetooth.copy')} onPress={() => webApp.copyLink().then(() => showSnack(t('appLinks.copied')), () => showSnack(t('appLinks.copyFailed')))} />
    </View>
  );
}
