// วิธีติดตั้งลงหน้าจอโฮม ตามเบราว์เซอร์ที่ใช้อยู่ มีเฉพาะชุดเว็บ
import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/i18n';
import { useWebApp, webApp } from '@/queries/useWebApp';
import type { WebApp } from '@/queries/webAppState';
import { Button } from '../Button';
import { InfoRow, List } from '../Card';
import { FieldError } from '../Field';
import type { IconName } from '../Icon';
import { Note } from '../Notice';
import { Sheet } from '../Sheet';
import { Text } from '../Text';
import { useColors } from '../theme';

export function InstallSheet({ open, hasData = false, onBackup, onClose }: {
  open: boolean; /** มีข้อมูลในเบราว์เซอร์นี้แล้ว ซึ่งบน iPhone ไม่ย้ายตามไปในแอปที่ติดตั้ง */ hasData?: boolean; onBackup?: () => void; onClose: () => void;
}) {
  const t = useT();
  const app = useWebApp();
  if (!app) return null;
  return (
    <Sheet open={open} title={t(app.installed ? 'install.done' : app.how === 'inApp' ? 'install.inApp' : 'install.title')} onClose={onClose}>
      {app.installed ? null : app.how === 'inApp' ? <OpenElsewhere /> : <HowTo app={app} onDone={onClose} />}
      {!app.installed && hasData && (app.how === 'ios' || app.how === 'inApp') && onBackup ? (
        <>
          <Note text={t('install.moveFirst')} icon="triangle-alert" />
          <Button kind="secondary" icon="lock" text={t('install.backup')} onPress={onBackup} />
        </>
      ) : null}
      {hasData || app.installed ? (
        <List>
          <InfoRow icon={app.offline ? 'circle-check' : 'wifi-off'} name={t(app.offline ? 'install.offline' : 'install.notOffline')} />
          <InfoRow icon={app.safe ? 'circle-check' : 'triangle-alert'} name={t(app.safe ? 'install.safe' : 'install.notSafe')} />
        </List>
      ) : null}
      {app.update ? (
        <>
          <Note text={t('update.why')} />
          <Button icon="refresh-cw" text={t('update.use')} onPress={webApp.update} />
        </>
      ) : null}
    </Sheet>
  );
}

const STEPS: Record<'ios' | 'menu', readonly { icon: IconName; title: 'install.ios1' | 'install.ios2' | 'install.ios3' | 'install.menu1' | 'install.menu2'; sub?: 'install.ios1Sub' | 'install.ios2Sub' | 'install.menu1Sub' }[]> = {
  ios: [{ icon: 'share', title: 'install.ios1', sub: 'install.ios1Sub' }, { icon: 'plus', title: 'install.ios2', sub: 'install.ios2Sub' }, { icon: 'house', title: 'install.ios3' }],
  menu: [{ icon: 'list', title: 'install.menu1', sub: 'install.menu1Sub' }, { icon: 'download', title: 'install.menu2' }],
};

function HowTo({ app, onDone }: { app: WebApp; onDone: () => void }) {
  const t = useT();
  const c = useColors();
  if (app.how === 'button') {
    return (
      <>
        <Text tone="text2">{t('install.whyOther')}</Text>
        <Button icon="download" text={t('install.button')} onPress={async () => { if (await webApp.install()) onDone(); }} />
      </>
    );
  }
  return (
    <>
      <Text tone="text2">{t(app.how === 'ios' ? 'install.why' : 'install.whyOther')}</Text>
      <View style={{ gap: 16 }}>
        {STEPS[app.how === 'ios' ? 'ios' : 'menu'].map(({ title, sub }, i) => (
          <View key={title} accessible style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface3 }}><Text kind="label">{String(i + 1)}</Text></View>
            <View style={{ flex: 1 }}>
              <Text kind="label">{t(title)}</Text>
              {sub ? <Text kind="caption" tone="text2">{t(sub)}</Text> : null}
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

function OpenElsewhere() {
  const t = useT();
  const [copied, setCopied] = useState<boolean | null>(null);
  return (
    <>
      <Text tone="text2">{t('install.inAppWhy')}</Text>
      <Button icon="link-2" text={t('install.copy')} onPress={() => webApp.copyLink().then(() => setCopied(true), () => setCopied(false))} />
      {copied ? <Note text={t('install.copied')} icon="circle-check" /> : copied === false ? <FieldError text={t('install.copyFailed')} /> : null}
    </>
  );
}
