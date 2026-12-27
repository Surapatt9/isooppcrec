// บัญชี: เข้าสู่ระบบ สมัคร ลืมรหัส รหัสหกหลัก และตั้งรหัสใหม่จากลิงก์ในอีเมล
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/i18n';
import { account, appleOnThisPhone, cloudReady, PASSWORD_MIN, useAccount, type CloudProblem } from '@/queries/useAccount';
import { Button, TextButton } from '@/ui/Button';
import { Segmented } from '@/ui/Choice';
import { Field, FieldError } from '@/ui/Field';
import { Icon, type IconName } from '@/ui/Icon';
import { Note } from '@/ui/Notice';
import { Screen, useGoBack } from '@/ui/Screen';
import { StateView } from '@/ui/StateView';
import { Text } from '@/ui/Text';

type Step = 'form' | 'code' | 'newPassword' | 'signedIn' | 'checkEmail' | 'resetSent';

export default function LoginScreen() {
  const t = useT();
  const back = useGoBack();
  if (!cloudReady) {
    return <Screen title={t('account.title')} center><StateView icon="cloud-off" title={t('login.off')} body={t('login.offWhy')} actions={[{ text: t('common.back'), kind: 'secondary', onPress: back }]} /></Screen>;
  }
  return <Login />;
}

function Login() {
  const t = useT();
  const router = useRouter();
  const back = useGoBack();
  const known = useAccount().data;
  const [step, setStep] = useState<Step>('form');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; code?: string }>({});
  const [problem, setProblem] = useState<CloudProblem | null>(null);
  // เปิดแอปมาพร้อมบัญชีที่ยังไม่ได้ใส่รหัสขั้นที่สอง
  const shown: Step = step === 'form' && known?.needsSecondStep ? 'code' : step;

  const url = Linking.useLinkingURL();
  const opened = useEffectEvent((result: Awaited<ReturnType<typeof account.openLink>>) => {
    // ตัวนำทางเขียนที่อยู่เดิมกลับลงแถบที่อยู่ของเบราว์เซอร์ จึงต้องลบรหัสใช้ครั้งเดียวออกจากหน้านี้ด้วย
    router.setParams({ code: undefined, reset: undefined, error: undefined, error_code: undefined, error_description: undefined });
    if (result.problem) return setProblem(result.problem);
    if (result.ok.reset) setStep('newPassword');
    else setStep(result.ok.result === 'second_step' ? 'code' : 'signedIn');
  });
  useEffect(() => {
    if (url && /[?&](code|error|error_code)=/.test(url)) void account.openLink(url).then((result) => opened(result));
  }, [url]);

  const check = (needsPassword: boolean): boolean => {
    const next: typeof errors = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = t(needsPassword ? 'login.badEmail' : 'login.emailFirst');
    if (needsPassword && (mode === 'up' ? [...password].length < PASSWORD_MIN : !password)) next.password = t(mode === 'up' ? 'login.shortPassword' : 'login.noPassword', { n: PASSWORD_MIN });
    setErrors(next);
    setProblem(null);
    return !Object.keys(next).length;
  };
  const submit = async () => {
    if (!check(true)) return;
    const result = await (mode === 'in' ? account.signIn : account.signUp)(email.trim(), password);
    if (result.problem) return setProblem(result.problem);
    setPassword('');
    setStep(result.ok === 'check_email' ? 'checkEmail' : result.ok === 'second_step' ? 'code' : 'signedIn');
  };
  const forgot = async () => {
    if (!check(false)) return;
    const result = await account.sendReset(email.trim());
    if (result.problem) setProblem(result.problem);
    else setStep('resetSent');
  };
  const withProvider = (provider: 'apple' | 'google') => async () => {
    setProblem(null);
    const result = await account.signInWith(provider);
    if (result.problem) setProblem(result.problem);
    else if (result.ok) setStep(result.ok === 'second_step' ? 'code' : 'signedIn');
  };
  const confirm = async () => {
    if (!/^\d{6}$/.test(code)) return setErrors({ code: t('login.codeShort') });
    const result = await account.confirmCode(code);
    if (result.problem) return setErrors({ code: t(`cloud.${result.problem}`) });
    setCode('');
    setErrors({});
    setStep('signedIn');
  };
  const savePassword = async () => {
    if ([...password].length < PASSWORD_MIN) return setErrors({ password: t('login.shortPassword', { n: PASSWORD_MIN }) });
    const result = await account.setPassword(password);
    if (result.problem) return setProblem(result.problem);
    setPassword('');
    setErrors({});
    setStep('signedIn');
  };
  const trouble = problem ? <FieldError text={t(`cloud.${problem}`)} /> : null;

  if (shown === 'signedIn' || shown === 'checkEmail' || shown === 'resetSent') {
    const look: Record<typeof shown, IconName> = { signedIn: 'circle-check', checkEmail: 'mail', resetSent: 'mail' };
    return (
      <Screen
        title={t('account.title')} center
        footer={
          shown === 'signedIn' ? (
            <>
              <Button text={t('login.goCloud')} onPress={() => router.replace('/privacy')} />
              <Button kind="secondary" text={t('common.done')} onPress={back} />
            </>
          ) : (
            <Button text={t('login.backToSignIn')} onPress={() => { setMode('in'); setStep('form'); }} />
          )
        }
      >
        <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: 12 }}>
          <Icon name={look[shown]} size={44} stroke={1.5} />
          <Text kind="heading" heading align="center">{t(`login.${shown}`)}</Text>
          <Text tone="text2" align="center">{t(`login.${shown}Why`)}</Text>
        </View>
      </Screen>
    );
  }
  if (shown === 'code') {
    return (
      <Screen
        title={t('account.title')} gap={20}
        footer={
          <>
            <Button text={t('login.confirm')} onPress={confirm} />
            <Button kind="ghost" text={t('login.backToEmail')} onPress={async () => { await account.signOut(); setErrors({}); setStep('form'); }} />
          </>
        }
      >
        <View style={{ gap: 8 }}>
          <Text kind="title" heading>{t('login.enterCode')}</Text>
          <Text tone="text2">{t('login.enterCodeWhy')}</Text>
        </View>
        <Field label={t('login.code')} kind="code" value={code} onChange={(v) => { setCode(v); setErrors({}); }} error={errors.code} onSubmit={confirm} />
        <Note text={t('login.codeNote')} />
      </Screen>
    );
  }
  if (shown === 'newPassword') {
    return (
      <Screen title={t('account.title')} gap={20} footer={<Button text={t('common.save')} onPress={savePassword} />}>
        <Text kind="title" heading>{t('login.newPassword')}</Text>
        <Field label={t('login.password')} kind="newPassword" value={password} onChange={(v) => { setPassword(v); setErrors({ email: errors.email }); }} hint={t('login.passwordHint', { n: PASSWORD_MIN })} error={errors.password} onSubmit={savePassword} />
        {trouble}
      </Screen>
    );
  }
  return (
    <Screen title={t('account.title')} gap={20}>
      <Text tone="text2">{t('login.why')}</Text>
      <Segmented label={t('login.mode')} options={[{ value: 'in', label: t('login.have') }, { value: 'up', label: t('login.new') }]} value={mode} onChange={(m) => { setMode(m); setErrors({}); setProblem(null); }} />
      <Field label={t('login.email')} kind="email" value={email} onChange={(v) => { setEmail(v); setErrors({ password: errors.password }); }} error={errors.email} />
      <Field key={mode} label={t('login.password')} kind={mode === 'in' ? 'password' : 'newPassword'} value={password} onChange={(v) => { setPassword(v); setErrors({ email: errors.email }); }} hint={mode === 'up' ? t('login.passwordHint', { n: PASSWORD_MIN }) : undefined} error={errors.password} onSubmit={submit} />
      {trouble}
      <Button text={t(mode === 'in' ? 'login.signIn' : 'login.signUp')} onPress={submit} />
      {mode === 'in' ? <View style={{ alignItems: 'center' }}><TextButton text={t('login.forgot')} chevron={false} onPress={forgot} /></View> : null}
      <Text kind="caption" tone="text3" align="center">{t('login.or')}</Text>
      <View style={{ gap: 12 }}>
        {/* App Store กำหนดให้มีปุ่ม Apple เมื่อมีผู้ให้บริการอื่น จึงวางไว้ก่อนบน iPhone */}
        {(appleOnThisPhone ? (['apple', 'google'] as const) : (['google', 'apple'] as const)).map((p) => <Button key={p} kind="secondary" text={t(`login.${p}`)} onPress={withProvider(p)} />)}
      </View>
      <Button kind="ghost" text={t('login.without')} onPress={back} />
    </Screen>
  );
}
