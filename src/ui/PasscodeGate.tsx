// ใส่รหัสของแอปในเบราว์เซอร์ ใช้ทั้งตอนเปิดแอปและตอนกลับเข้ามาหลังออกไปนาน
import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/i18n';
import { startOver } from '@/queries/useStartup';
import { Button } from './Button';
import { Field } from './Field';
import { Icon } from './Icon';
import { StateView } from './StateView';
import { Text } from './Text';

/** onTry คืน false เมื่อรหัสผิด */
export function PasscodeEntry({ button, danger = false, onTry }: { button: string; danger?: boolean; onTry: (passcode: string) => Promise<boolean> }) {
  const t = useT();
  const [passcode, setPasscode] = useState('');
  const [wrong, setWrong] = useState(false);
  const submit = async () => {
    if (!passcode) return setWrong(true);
    if (await onTry(passcode)) return;
    setPasscode('');
    setWrong(true);
  };
  return (
    <View style={{ gap: 16 }}>
      <Field label={t('passcode.field')} kind="password" value={passcode} onChange={(v) => { setPasscode(v); setWrong(false); }} error={wrong ? t('passcode.wrong') : null} onSubmit={submit} />
      <Button kind={danger ? 'danger' : 'primary'} text={button} onPress={submit} />
    </View>
  );
}

export function PasscodeGate({ onTry }: { onTry: (passcode: string) => Promise<boolean> }) {
  const t = useT();
  const [forgot, setForgot] = useState(false);
  if (forgot) {
    return (
      <StateView
        icon="triangle-alert" title={t('passcode.forgotTitle')} body={t('passcode.forgotWhy')}
        actions={[
          { text: t('passcode.backToEnter'), kind: 'secondary', onPress: () => setForgot(false) },
          { text: t('startup.eraseOld'), kind: 'danger', onPress: startOver },
        ]}
      />
    );
  }
  return (
    <View style={{ alignSelf: 'stretch', gap: 28 }}>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Icon name="lock" size={44} stroke={1.5} />
        <Text kind="heading" heading align="center">{t('passcode.title')}</Text>
        <Text tone="text2" align="center">{t('passcode.body')}</Text>
      </View>
      <View style={{ gap: 12 }}>
        <PasscodeEntry button={t('lock.unlock')} onTry={onTry} />
        <Button kind="ghost" text={t('passcode.forgot')} onPress={() => setForgot(true)} />
      </View>
    </View>
  );
}
