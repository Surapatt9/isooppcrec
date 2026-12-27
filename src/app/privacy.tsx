// ความเป็นส่วนตัว: ความยินยอม การล็อก การสำรอง และการส่งออกหรือลบข้อมูล
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useDisplay, useFormat, useT } from '@/i18n';
import { cloudReady, useAccount } from '@/queries/useAccount';
import { cloudActions, consentText, lockActions, useCloud, useConsentHistory, useConsents, useLock } from '@/queries/usePrivacy';
import { Button } from '@/ui/Button';
import { InfoRow, List, NavRow, Section, ToggleRow } from '@/ui/Card';
import { FieldError } from '@/ui/Field';
import { EraseAllSheet, EraseSomeSheet } from '@/ui/forms/EraseSheets';
import { ExportSheet } from '@/ui/forms/ExportSheet';
import { RemovePasscodeSheet, SetPasscodeSheet } from '@/ui/forms/PasscodeSheets';
import { RestoreSheet } from '@/ui/forms/RestoreSheet';
import { TwoFactorSheet } from '@/ui/forms/TwoFactorSheet';
import { Icon } from '@/ui/Icon';
import { Note } from '@/ui/Notice';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { ReadFailed } from '@/ui/StateView';
import { Text } from '@/ui/Text';

type Open = 'export' | 'restore' | 'eraseSome' | 'eraseAll' | 'log' | 'twoFactor' | 'setPasscode' | 'removePasscode';

export default function PrivacyScreen() {
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ open?: string }>();
  const { language } = useDisplay();
  const consents = useConsents();
  const lock = useLock();
  const user = useAccount().data;
  const [open, setOpen] = useState<Open | null>(params.open === 'twoFactor' || params.open === 'eraseAll' || params.open === 'export' ? params.open : null);
  const [lockProblem, setLockProblem] = useState<string | null>(null);
  const close = () => setOpen(null);

  const toggleLock = async (on: boolean) => {
    setLockProblem(null);
    if (lockActions.byPasscode) return setOpen(on ? 'setPasscode' : 'removePasscode');
    if (!(await lockActions.available())) return setLockProblem(t('lock.noneOnPhone'));
    // ผู้ใช้ยกเลิกหน้าต่างยืนยัน สวิตช์จึงอยู่ที่เดิม
    await lockActions.setLock(on);
  };

  return (
    <Screen title={t('privacy.title')}>
      <Section title={t('privacy.consents')}>
        <Text kind="caption" tone="text2">{t('privacy.consentsSub')}</Text>
        {consents.failed ? <ReadFailed onRetry={consents.reload} /> : null}
        <List inset={16}>
          {(consents.data ?? []).map(({ purpose, granted }) => (
            <NavRow
              key={purpose} name={consentText(purpose, language).name}
              right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{granted ? <Icon name="check" size={16} /> : null}<Text kind="caption" tone={granted ? 'text' : 'text3'}>{t(granted ? 'common.on' : 'common.off')}</Text></View>}
              onPress={() => router.push(`/consent/${purpose}`)}
            />
          ))}
        </List>
      </Section>
      {cloudReady ? <CloudSection signedIn={!!user && !user.needsSecondStep} /> : null}
      <Section title={t('lock.section')}>
        <List>
          <ToggleRow icon={lockActions.byPasscode ? 'lock' : 'scan-face'} name={t('lock.withFace')} sub={t('lock.withFaceSub')} on={lock.lock} onChange={toggleLock} />
          {lockActions.canHide ? <ToggleRow icon="eye-off" name={t('lock.hide')} sub={t('lock.hideSub')} on={lock.hideScreen} onChange={lockActions.setHideScreen} /> : null}
          {cloudReady ? <NavRow icon="key-round" name={t('twoFactor.title')} sub={t(user ? 'twoFactor.sub' : 'twoFactor.needsAccount')} onPress={() => (user ? setOpen('twoFactor') : router.push('/login'))} /> : null}
        </List>
        {lockProblem ? <FieldError text={lockProblem} /> : null}
      </Section>
      <Section title={t('privacy.yourData')}>
        <List>
          <NavRow icon="download" name={t('privacy.exportAll')} sub={t('privacy.exportAllSub')} onPress={() => setOpen('export')} />
          <NavRow icon="upload" name={t('restore.title')} sub={t('restore.sub')} onPress={() => setOpen('restore')} />
          <NavRow icon="eraser" name={t('privacy.eraseSome')} sub={t('privacy.eraseSomeSub')} onPress={() => setOpen('eraseSome')} />
          <NavRow icon="scroll-text" name={t('privacy.log')} sub={t('privacy.logSub')} onPress={() => setOpen('log')} />
          <NavRow icon="trash-2" danger name={t(user ? 'privacy.eraseAll' : 'privacy.eraseAllLocal')} onPress={() => setOpen('eraseAll')} />
        </List>
      </Section>
      <Note text={t('privacy.where')} icon="lock" />
      <ExportSheet open={open === 'export'} onClose={close} />
      <RestoreSheet open={open === 'restore'} onClose={close} />
      <EraseSomeSheet open={open === 'eraseSome'} onClose={close} />
      <EraseAllSheet open={open === 'eraseAll'} withAccount={!!user} onClose={close} />
      {cloudReady ? <TwoFactorSheet open={open === 'twoFactor' && !!user} onClose={close} /> : null}
      {lockActions.byPasscode ? (
        <>
          <SetPasscodeSheet open={open === 'setPasscode'} onClose={close} />
          <RemovePasscodeSheet open={open === 'removePasscode'} onClose={close} />
        </>
      ) : null}
      <LogSheet open={open === 'log'} onClose={close} />
    </Screen>
  );
}

function CloudSection({ signedIn }: { signedIn: boolean }) {
  const t = useT();
  const format = useFormat();
  const router = useRouter();
  const { data } = useCloud();
  const consents = useConsents().data ?? [];
  const [sure, setSure] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!data) return null;
  const agreed = consents.filter((c) => c.purpose !== 'process_health_data').every((c) => c.granted);
  const last = data.lastRun?.finishedAt;
  const status = data.running ? t('cloud.running') : data.enabled ? (last ? t('cloud.last', { when: format.when(last) }) : t('cloud.neverRun')) : t('cloud.isOff');
  const say = (code: Awaited<ReturnType<typeof cloudActions.sync>>) => setProblem(code ? t(`cloud.${code}`) : null);
  const shownProblem = problem ?? (data.enabled && data.problem ? t(`cloud.${data.problem}`) : null);
  return (
    <Section title={t('cloud.title')}>
      <List>
        <InfoRow icon={data.enabled ? 'cloud' : 'cloud-off'} name={status} sub={data.enabled && data.waiting ? t('cloud.waiting', { n: data.waiting }) : undefined} />
        {!agreed ? <NavRow icon="shield-check" name={t('cloud.turnOn')} sub={t('cloud.turnOnSub')} onPress={() => router.push(consents.find((c) => c.purpose === 'cloud_sync')?.granted ? '/consent/cross_border_transfer' : '/consent/cloud_sync')} />
          : !signedIn ? <NavRow icon="log-in" name={t('login.signIn')} sub={t('cloud.needsAccount')} onPress={() => router.push('/login')} />
            : data.enabled ? <NavRow icon="refresh-cw" chevron={false} name={t('cloud.syncNow')} onPress={async () => say(await cloudActions.sync())} />
              : <NavRow icon="upload" chevron={false} name={t('cloud.start')} onPress={async () => say(await cloudActions.enable())} />}
        {signedIn ? <NavRow icon="trash-2" danger chevron={false} name={t(sure ? 'cloud.eraseSure' : 'consent.eraseCopy')} sub={sure ? t('cloud.eraseSureSub') : undefined} onPress={async () => {
          if (!sure) return setSure(true);
          say(await cloudActions.eraseCopy());
          setSure(false);
        }} /> : null}
      </List>
      {sure ? <Button kind="ghost" small text={t('common.cancel')} onPress={() => setSure(false)} /> : null}
      {shownProblem ? <FieldError text={shownProblem} /> : null}
    </Section>
  );
}

function LogSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const format = useFormat();
  const { language } = useDisplay();
  const history = useConsentHistory().data ?? [];
  return (
    <Sheet open={open} title={t('privacy.log')} onClose={onClose}>
      <Text kind="caption" tone="text2">{t('privacy.logFixed')}</Text>
      {history.length ? (
        <List inset={16}>
          {history.map((e) => (
            <InfoRow key={e.id} name={consentText(e.purpose, language).name} sub={`${format.when(e.recordedAt)} · ${t('privacy.version', { version: e.policyVersion })}`} right={<Text kind="caption" tone={e.granted ? 'text' : 'text2'}>{t(e.granted ? 'consent.agree' : 'consent.withdrawn')}</Text>} />
          ))}
        </List>
      ) : (
        <Text kind="support" tone="text2">{t('privacy.logEmpty')}</Text>
      )}
    </Sheet>
  );
}
