// เริ่มใช้งานห้าขั้น: แนะนำ ความเป็นส่วนตัว ความยินยอม ข้อมูลส่วนตัว และแหล่งข้อมูล
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { Canvas, Path } from '@/charts/draw';
import { arcPath } from '@/charts/paths';
import { useDisplay, useT, type TextKey } from '@/i18n';
import { cloudReady } from '@/queries/useAccount';
import { consentText, grant, useConsent } from '@/queries/usePrivacy';
import { useSettings } from '@/queries/useSettings';
import { finishWelcome } from '@/queries/useStartup';
import { useWebApp } from '@/queries/useWebApp';
import { Button } from '@/ui/Button';
import { List, NavRow } from '@/ui/Card';
import { ConsentFacts } from '@/ui/ConsentFacts';
import { FieldError } from '@/ui/Field';
import { InstallSheet } from '@/ui/forms/InstallSheet';
import { PersonForm } from '@/ui/forms/PersonForm';
import { QuickEntry } from '@/ui/forms/QuickEntry';
import { RestoreSheet } from '@/ui/forms/RestoreSheet';
import { Icon, type IconName } from '@/ui/Icon';
import { Banner, Note } from '@/ui/Notice';
import { Screen } from '@/ui/Screen';
import { Skeleton } from '@/ui/StateView';
import { onSystemBack } from '@/ui/system';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';
import { ring } from '@/ui/tokens';

const LAST = 4;

export default function OnboardingScreen() {
  const [step, setStep] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (!step) return;
    return onSystemBack(() => setStep(step - 1));
  }, [step]);
  const next = () => setStep((s) => Math.min(LAST, s + 1));
  if (step === 0) return <Welcome onNext={next} />;
  const props = { onBack: () => setStep(step - 1), scrollRef: scroll, title: undefined, gap: 20, right: undefined };
  const bars = <Progress step={step} />;
  return step === 1 ? <OnYourPhone {...props} bars={bars} onNext={next} /> : step === 2 ? <AskConsent {...props} bars={bars} onNext={next} /> : step === 3 ? <AboutYou {...props} bars={bars} onNext={next} /> : <Sources {...props} bars={bars} />;
}

interface StepProps {
  onBack: () => void;
  scrollRef: React.Ref<ScrollViewInstance>;
  gap: number;
  bars: ReactNode;
}

function Progress({ step }: { step: number }) {
  const c = useColors();
  const t = useT();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={t('welcome.step', { n: step, max: LAST })} style={{ flexDirection: 'row', gap: 6 }}>
      {Array.from({ length: LAST }, (_, i) => <View key={i} style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: i < step ? c.text : c.surface3 }} />)}
    </View>
  );
}

const Heading = ({ title, body }: { title: string; body?: string }) => (
  <View style={{ gap: 8 }}>
    <Text kind="title" heading>{title}</Text>
    {body ? <Text tone="text2">{body}</Text> : null}
  </View>
);

/** วงสามสีของการนอน การฟื้นตัว และกิจกรรม เป็นภาพประกอบ ไม่ใช่คะแนน */
function Mark({ size }: { size: number }) {
  const c = useColors();
  const part = ring.sweep / 3;
  return (
    <View aria-hidden style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Canvas style={{ position: 'absolute', width: size, height: size }}>
        {([c.activity, c.good, c.sleep] as const).map((color, i) => (
          <Path key={color} path={arcPath(size, 18, ring.start + i * part + (i ? 5 : 0), part - (i === 1 ? 10 : 5))} style="stroke" strokeWidth={18} strokeCap="round" color={color} />
        ))}
      </Canvas>
      <Text kind="display" size={48} line={56}>isoop</Text>
    </View>
  );
}

function Welcome({ onNext }: { onNext: () => void }) {
  const t = useT();
  const router = useRouter();
  const [restoring, setRestoring] = useState(false);
  const [installing, setInstalling] = useState(false);
  // บน iPhone ข้อมูลในเบราว์เซอร์กับในแอปที่ติดตั้งแยกกัน จึงชวนติดตั้งก่อนเริ่มบันทึก
  const app = useWebApp();
  const installFirst = !!app && app.phone && !app.installed;
  return (
    <Screen
      root title="" center
      footer={
        <>
          {installFirst ? (
            <>
              <Button icon="download" text={t(app.how === 'inApp' ? 'install.inApp' : 'install.title')} onPress={() => setInstalling(true)} />
              <Button kind="secondary" text={t('install.later')} onPress={onNext} />
            </>
          ) : (
            <Button text={t('welcome.start')} onPress={onNext} />
          )}
          {cloudReady ? <Button kind="secondary" text={t('welcome.haveAccount')} onPress={() => router.push('/login')} /> : null}
          <Button kind="ghost" text={t('restore.title')} onPress={() => setRestoring(true)} />
        </>
      }
    >
      <View style={{ alignItems: 'center', gap: 36 }}>
        <Mark size={236} />
        <View style={{ gap: 12 }}>
          <Text kind="title" heading align="center">{t('welcome.title')}</Text>
          <Text tone="text2" align="center">{t('welcome.body')}</Text>
        </View>
      </View>
      <InstallSheet open={installing} onClose={() => setInstalling(false)} />
      <RestoreSheet open={restoring} onClose={() => setRestoring(false)} />
    </Screen>
  );
}

const POINTS: readonly [IconName, TextKey, TextKey][] = [
  ['lock', 'welcome.local', 'welcome.localSub'], ['cloud-off', 'welcome.nothingOut', 'welcome.nothingOutSub'],
  ['triangle-alert', 'welcome.lost', 'welcome.lostSub'], ['stethoscope', 'welcome.medical', 'welcome.medicalSub'],
];

function OnYourPhone({ bars, onNext, ...screen }: StepProps & { onNext: () => void }) {
  const t = useT();
  return (
    <Screen {...screen} footer={<Button text={t('common.next')} onPress={onNext} />}>
      {bars}
      <Heading title={t('welcome.phoneTitle')} body={t('welcome.phoneBody')} />
      <View style={{ gap: 20 }}>
        {POINTS.map(([icon, title, sub]) => (
          <View key={title} accessible style={{ flexDirection: 'row', gap: 16 }}>
            <Icon name={icon} size={24} tone="text2" />
            <View style={{ flex: 1 }}>
              <Text kind="label">{t(title)}</Text>
              <Text kind="support" tone="text2">{t(sub)}</Text>
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}

function AskConsent({ bars, onNext, ...screen }: StepProps & { onNext: () => void }) {
  const t = useT();
  const { language } = useDisplay();
  const text = consentText('process_health_data', language);
  const already = useConsent('process_health_data').data?.granted ?? false;
  const [refused, setRefused] = useState(false);
  const [failed, setFailed] = useState(false);
  const agree = async () => {
    try {
      await grant('process_health_data');
      setRefused(false);
      setFailed(false);
      onNext();
    } catch {
      setFailed(true);
    }
  };
  return (
    <Screen
      {...screen}
      footer={
        already ? <Button text={t('common.next')} onPress={onNext} /> : (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {refused ? <Button kind="secondary" text={t('common.home')} onPress={finishWelcome} style={{ flex: 1 }} /> : <Button kind="secondary" text={t('welcome.refuse')} onPress={() => setRefused(true)} style={{ flex: 1 }} />}
            <Button text={t(refused ? 'welcome.changeMind' : 'welcome.allow')} onPress={agree} style={{ flex: 1 }} />
          </View>
        )
      }
    >
      {bars}
      <Heading title={text.question} body={text.why} />
      <ConsentFacts text={text} local />
      {already ? <Note text={t('consent.isOn')} icon="circle-check" /> : null}
      {refused && !already ? <Banner icon="info" tone="text2" title={t('welcome.refused')} body={t('welcome.refusedSub')} /> : null}
      {failed ? <FieldError text={t('state.saveFailed')} /> : null}
    </Screen>
  );
}

function AboutYou({ bars, onNext, ...screen }: StepProps & { onNext: () => void }) {
  const t = useT();
  const settings = useSettings();
  return (
    <Screen {...screen}>
      {bars}
      <Heading title={t('welcome.you')} body={t('welcome.youSub')} />
      {settings.data ? <PersonForm profile={settings.data.profile} withWeight saveText={t('welcome.saveAndGo')} onDone={onNext} /> : <Skeleton blocks={[{ height: 280 }]} />}
      <Button kind="ghost" text={t('welcome.skip')} onPress={onNext} />
    </Screen>
  );
}

function Sources({ bars, ...screen }: StepProps) {
  const t = useT();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  return (
    <Screen {...screen} footer={<Button text={t('common.home')} onPress={finishWelcome} />}>
      {bars}
      <Heading title={t('welcome.sources')} body={t('welcome.sourcesSub')} />
      <List>
        <NavRow icon="watch" name="MAJDOMO LOOP" sub={t('welcome.bandSub')} onPress={async () => { await finishWelcome(); router.push('/device/setup'); }} />
        <NavRow icon="pencil" name={t('entry.title')} sub={t('home.addSub')} onPress={() => setAdding(true)} />
      </List>
      <Note text={t('welcome.fourteen')} />
      <QuickEntry open={adding} onClose={() => setAdding(false)} />
    </Screen>
  );
}
