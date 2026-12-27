// ตั้งและเลิกใช้รหัสของแอป มีเฉพาะในเบราว์เซอร์ มือถือที่ติดตั้งจาก store ใช้ใบหน้าหรือลายนิ้วมือ
import { useState } from 'react';

import { useT } from '@/i18n';
import { lockActions, PASSCODE_MIN } from '@/queries/usePrivacy';
import { Button } from '../Button';
import { Field, FieldError } from '../Field';
import { Note } from '../Notice';
import { PasscodeEntry } from '../PasscodeGate';
import { Sheet } from '../Sheet';
import { Text } from '../Text';

export function SetPasscodeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return <Sheet open={open} title={t('passcode.set')} onClose={onClose}><SetPasscode onDone={onClose} /></Sheet>;
}

function SetPasscode({ onDone }: { onDone: () => void }) {
  const t = useT();
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [errors, setErrors] = useState<{ first?: string; second?: string; failed?: boolean }>({});
  const save = async () => {
    if ([...first].length < PASSCODE_MIN) return setErrors({ first: t('passcode.short', { n: PASSCODE_MIN }) });
    if (first !== second) return setErrors({ second: t('passcode.differs') });
    try {
      await lockActions.setPasscode(first);
      onDone();
    } catch {
      setErrors({ failed: true });
    }
  };
  return (
    <>
      <Field label={t('passcode.field')} kind="newPassword" value={first} onChange={(v) => { setFirst(v); setErrors({}); }} hint={t('passcode.hint', { n: PASSCODE_MIN })} error={errors.first} />
      <Field label={t('passcode.again')} kind="newPassword" value={second} onChange={(v) => { setSecond(v); setErrors({}); }} error={errors.second} onSubmit={save} />
      <Note text={t('passcode.lost')} icon="triangle-alert" />
      {errors.failed ? <FieldError text={t('passcode.failed')} /> : null}
      <Button text={t('passcode.save')} icon="lock" onPress={save} />
    </>
  );
}

export function RemovePasscodeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet open={open} title={t('passcode.off')} onClose={onClose}>
      <Text tone="text2">{t('passcode.offWhy')}</Text>
      <PasscodeEntry
        danger button={t('passcode.off')}
        onTry={async (passcode) => {
          const ok = await lockActions.removePasscode(passcode);
          if (ok) onClose();
          return ok;
        }}
      />
    </Sheet>
  );
}
