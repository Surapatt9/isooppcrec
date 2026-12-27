// โปรไฟล์: ข้อมูลส่วนตัว เป้าหมาย อุปกรณ์ และทางเข้าการตั้งค่าทั้งหมด
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useFormat, useT } from '@/i18n';
import { account, cloudReady, useAccount } from '@/queries/useAccount';
import { useBand, usePairedBands } from '@/queries/useDevice';
import { useLatest } from '@/queries/useMetric';
import { useCloud } from '@/queries/usePrivacy';
import { useSettings } from '@/queries/useSettings';
import { useWebApp } from '@/queries/useWebApp';
import { bandStatus } from '@/ui/bandStatus';
import { Button, IconButton } from '@/ui/Button';
import { Card, CardButton, List, NavRow, Section } from '@/ui/Card';
import { GOAL_NAMES, useGoalText } from '@/ui/forms/GoalsSheet';
import { InstallSheet } from '@/ui/forms/InstallSheet';
import { LinksSheet } from '@/ui/forms/LinksSheet';
import { PersonForm } from '@/ui/forms/PersonForm';
import { Icon, type IconName } from '@/ui/Icon';
import { Note } from '@/ui/Notice';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { ReadFailed, Skeleton } from '@/ui/StateView';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';

const GOAL_ICON: Record<(typeof GOAL_NAMES)[number], IconName> = { steps: 'footprints', sleepMinutes: 'moon', activeMinutes: 'timer', activeCalories: 'flame' };

export default function ProfileScreen() {
  const t = useT();
  const c = useColors();
  const format = useFormat();
  const router = useRouter();
  const settings = useSettings();
  const weight = useLatest(['weight']).data?.weight;
  const band = bandStatus(useBand(), usePairedBands().data ?? [], t);
  const user = useAccount().data;
  const cloud = useCloud().data;
  const goalText = useGoalText();
  const web = useWebApp();
  const [sheet, setSheet] = useState<'person' | 'account' | 'about' | 'install' | 'links' | null>(null);
  const close = () => setSheet(null);
  const { profile, preferences } = settings.data ?? {};
  const facts = profile
    ? [
        profile.sex && profile.sex !== 'not_specified' ? t(`sex.${profile.sex}`) : null,
        profile.birthYear ? t('profile.age', { n: new Date().getFullYear() - profile.birthYear }) : null,
        profile.heightCm ? `${format.number(profile.heightCm)} ${t('unit.cm')}` : null,
        weight?.value != null ? Object.values(format.value('weight', weight.value, weight.unit)).join(' ') : null,
      ].filter(Boolean).join(' · ')
    : '';
  return (
    <Screen root title={t('tab.profile')} right={<IconButton icon="settings" label={t('settings.title')} onPress={() => router.push('/settings')} />}>
      {settings.failed ? <ReadFailed onRetry={settings.reload} /> : null}
      {settings.loading ? <Skeleton blocks={[{ height: 88 }, { height: 200 }]} /> : null}
      {profile && preferences ? (
        <>
          <CardButton label={`${t('profile.person')} ${facts || t('profile.noFacts')}`} onPress={() => setSheet('person')} style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface3 }}><Icon name="user-round" size={24} /></View>
            <View style={{ flex: 1 }}>
              <Text kind="heading">{profile.displayName || t('profile.person')}</Text>
              <Text kind="caption" tone="text2">{facts || t('profile.noFacts')}</Text>
            </View>
            <Icon name="chevron-right" size={18} tone="text3" />
          </CardButton>
          <Section title={t('goal.title')} action={{ text: t('common.edit'), label: t('goal.edit'), onPress: () => router.push('/settings') }}>
            <Card style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 0, rowGap: 20 }}>
              {GOAL_NAMES.map((name) => (
                <View key={name} accessible style={{ width: '50%', gap: 4 }}>
                  <Icon name={GOAL_ICON[name]} size={20} tone="text2" />
                  <Text kind="valueSmall">{goalText(name, preferences.goals[name])}</Text>
                  <Text kind="caption" tone="text2">{t(`goal.${name}`)}</Text>
                </View>
              ))}
            </Card>
          </Section>
          <Section title={t('profile.dataAndDevices')}>
            <List><NavRow icon="watch" name={t('device.title')} sub={band.title} onPress={() => router.push('/device')} /></List>
          </Section>
          <Section title={t('profile.app')}>
            <List>
              {web ? (
                <NavRow
                  icon="smartphone" name={t(web.installed ? 'install.done' : 'install.title')}
                  sub={web.update ? t('update.ready') : web.installed ? t(web.offline ? 'install.offline' : 'install.notOffline') : t('install.sub')}
                  onPress={() => setSheet('install')}
                />
              ) : null}
              {web ? <NavRow icon="link-2" name={t('appLinks.title')} sub={t('appLinks.sub')} onPress={() => setSheet('links')} /> : null}
              <NavRow icon="shield-check" name={t('privacy.titleLong')} onPress={() => router.push('/privacy')} />
              <NavRow icon="settings" name={t('settings.title')} onPress={() => router.push('/settings')} />
              {cloudReady ? (
                <NavRow
                  icon={user ? 'circle-user-round' : 'log-in'} name={t('account.title')}
                  sub={!user ? t('account.signedOut') : user.needsSecondStep ? t('account.needsCode') : t(cloud?.enabled ? 'account.withCloud' : 'account.noCloud')}
                  onPress={() => (user && !user.needsSecondStep ? setSheet('account') : router.push('/login'))}
                />
              ) : null}
              <NavRow icon="info" name={t('about.title')} onPress={() => setSheet('about')} />
            </List>
          </Section>
          <Text kind="caption" tone="text3" align="center">{t('about.notMedical')}</Text>
          <Sheet open={sheet === 'person'} title={t('profile.person')} onClose={close}><PersonForm profile={profile} onDone={close} withName /></Sheet>
        </>
      ) : null}
      <Sheet open={sheet === 'account' && !!user} title={t('account.title')} onClose={close}>
        <Text kind="label">{user?.email ?? t('account.noEmail')}</Text>
        <List>
          <NavRow icon="key-round" name={t('twoFactor.title')} sub={t('twoFactor.sub')} onPress={() => { close(); router.push('/privacy?open=twoFactor'); }} />
          <NavRow icon="trash-2" danger name={t('privacy.eraseAll')} onPress={() => { close(); router.push('/privacy?open=eraseAll'); }} />
        </List>
        <Note text={t('account.signOutWhat')} />
        <Button kind="secondary" icon="log-out" text={t('account.signOut')} onPress={async () => { await account.signOut(); close(); }} />
      </Sheet>
      <InstallSheet open={sheet === 'install'} hasData onClose={close} onBackup={() => { close(); router.push('/privacy?open=export'); }} />
      <LinksSheet open={sheet === 'links'} onClose={close} />
      <Sheet open={sheet === 'about'} title={t('about.title')} onClose={close}>
        <Text kind="label">{`isoop ${Constants.expoConfig?.version ?? ''}`}</Text>
        <Text tone="text2">{t('about.body')}</Text>
        <Text kind="caption" tone="text2">{t('about.licenses')}</Text>
      </Sheet>
    </Screen>
  );
}
