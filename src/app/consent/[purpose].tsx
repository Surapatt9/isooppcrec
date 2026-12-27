// ขอและถอนความยินยอมทีละข้อ ปุ่มทั้งสองขนาดเท่ากัน และถอนได้ในจำนวนขั้นไม่มากกว่าตอนให้
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useDisplay, useT } from '@/i18n';
import { useAccount } from '@/queries/useAccount';
import { cloudActions, consentText, grant, isPurposeInUse, useConsent, withdraw, type Purpose } from '@/queries/usePrivacy';
import { Button } from '@/ui/Button';
import { ConsentFacts } from '@/ui/ConsentFacts';
import { FieldError } from '@/ui/Field';
import { Icon } from '@/ui/Icon';
import { Note } from '@/ui/Notice';
import { Screen, useGoBack } from '@/ui/Screen';
import { ReadFailed, Skeleton, StateView } from '@/ui/StateView';
import { Text } from '@/ui/Text';

export default function ConsentScreen() {
  const t = useT();
  const { purpose = '' } = useLocalSearchParams<{ purpose: string }>();
  const back = useGoBack();
  if (!isPurposeInUse(purpose)) {
    return <Screen title={t('consent.title')} center><StateView icon="circle-help" title={t('consent.unknown')} actions={[{ text: t('common.back'), kind: 'secondary', onPress: back }]} /></Screen>;
  }
  return <OneConsent key={purpose} purpose={purpose} />;
}

type End = 'granted' | 'refused' | 'withdrawn';

function OneConsent({ purpose }: { purpose: Purpose }) {
  const t = useT();
  const router = useRouter();
  const back = useGoBack();
  const { language } = useDisplay();
  const text = consentText(purpose, language);
  const now = useConsent(purpose);
  const account = useAccount().data;
  const [end, setEnd] = useState<End | null>(null);
  const [failed, setFailed] = useState(false);
  const [cloudProblem, setCloudProblem] = useState<string | null>(null);
  const [copy, setCopy] = useState<'ask' | 'kept' | 'erased' | null>(null);
  const isCloud = purpose === 'cloud_sync' || purpose === 'cross_border_transfer';

  const agree = async () => {
    setFailed(false);
    try {
      const next = await grant(purpose);
      if (next) return router.replace(`/consent/${next}`);
      // ยินยอมครบสองข้อและเข้าสู่ระบบแล้ว จึงเริ่มสำรองได้เลย
      if (isCloud && account && !account.needsSecondStep) {
        const problem = await cloudActions.enable();
        if (problem) setCloudProblem(t(`cloud.${problem}`));
      }
      setEnd('granted');
    } catch {
      setFailed(true);
    }
  };
  const stop = async () => {
    setFailed(false);
    try {
      await withdraw(purpose);
      if (isCloud && account) setCopy('ask');
      setEnd('withdrawn');
    } catch {
      setFailed(true);
    }
  };

  if (now.failed) return <Screen title={t('consent.title')}><ReadFailed onRetry={now.reload} /></Screen>;
  if (!now.data) return <Screen title={t('consent.title')}><Skeleton blocks={[{ height: 80 }, { height: 320 }]} /></Screen>;
  if (end) {
    const needsAccount = end === 'granted' && isCloud && (!account || account.needsSecondStep);
    return (
      <Screen
        title={t('consent.title')} center
        footer={
          <>
            {needsAccount ? <Button text={t('login.signIn')} onPress={() => router.replace('/login')} /> : null}
            <Button text={t('common.done')} kind={needsAccount ? 'secondary' : 'primary'} onPress={back} />
          </>
        }
      >
        <View style={{ alignItems: 'center', gap: 12 }}>
          <Icon name={end === 'granted' ? 'shield-check' : 'undo-2'} size={44} stroke={1.5} />
          <Text kind="heading" heading align="center">{t(`consent.end.${end}`, { name: text.name })}</Text>
          <Text tone="text2" align="center">{needsAccount ? t('consent.needsAccount') : end === 'granted' ? t('consent.changeLater') : end === 'withdrawn' ? text.ifWithdrawn : t('consent.nothingSent')}</Text>
          {cloudProblem ? <FieldError text={cloudProblem} /> : null}
        </View>
        {end === 'withdrawn' && copy === 'ask' ? (
          <View style={{ gap: 12 }}>
            <Text kind="label" align="center">{t('consent.askCopy')}</Text>
            <Button kind="danger" text={t('consent.eraseCopy')} onPress={async () => {
              const problem = await cloudActions.eraseCopy();
              setCloudProblem(problem ? t(`cloud.${problem}`) : null);
              if (!problem) setCopy('erased');
            }} />
            <Button kind="secondary" text={t('consent.keepCopy')} onPress={() => setCopy('kept')} />
          </View>
        ) : null}
        {copy === 'erased' ? <Note text={t('consent.copyErased')} icon="circle-check" /> : null}
        {copy === 'kept' ? <Note text={t('consent.copyKept')} /> : null}
      </Screen>
    );
  }
  const { granted } = now.data;
  return (
    <Screen
      title={t('consent.title')}
      footer={
        granted ? (
          <Button kind="danger" text={t('consent.withdrawNow')} onPress={stop} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button kind="secondary" text={t('consent.refuse')} onPress={() => setEnd('refused')} style={{ flex: 1 }} />
            <Button text={t('consent.agree')} onPress={agree} style={{ flex: 1 }} />
          </View>
        )
      }
    >
      <View style={{ gap: 8 }}>
        <Text kind="title" heading>{granted ? text.name : text.question}</Text>
        <Text tone="text2">{text.why}</Text>
        {granted ? <Note text={t('consent.isOn')} icon="circle-check" /> : null}
      </View>
      <ConsentFacts text={text} local={purpose === 'process_health_data'} />
      <Note text={`${t('consent.ifWithdrawn')} ${text.ifWithdrawn}`} />
      {failed ? <FieldError text={t('state.saveFailed')} /> : null}
    </Screen>
  );
}
