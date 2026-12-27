// เข้าสู่ระบบสองขั้นด้วยแอปยืนยัน ไม่มีรหัสสำรอง จึงชวนให้เพิ่มเครื่องที่สอง
import { useState } from 'react';

import { useFormat, useT } from '@/i18n';
import { account, useAuthenticators, type CloudProblem, type NewAuthenticator } from '@/queries/useAccount';
import { Button } from '../Button';
import { InfoRow, List, NavRow } from '../Card';
import { Field, FieldError } from '../Field';
import { Note } from '../Notice';
import { Sheet } from '../Sheet';
import { Skeleton } from '../StateView';
import { Text } from '../Text';

export function TwoFactorSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return <Sheet open={open} title={t('twoFactor.title')} onClose={onClose}><TwoFactor /></Sheet>;
}

function TwoFactor() {
  const t = useT();
  const format = useFormat();
  const live = useAuthenticators(true);
  const [adding, setAdding] = useState<NewAuthenticator | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [problem, setProblem] = useState<CloudProblem | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  if (!live.data) return <Skeleton blocks={[{ height: 120 }]} />;
  if (live.data.problem) return <><FieldError text={t(`cloud.${live.data.problem}`)} /><Button kind="secondary" text={t('common.retry')} onPress={live.reload} /></>;
  const list = live.data.ok ?? [];

  if (adding) {
    return (
      <>
        <Text tone="text2">{t('twoFactor.scan')}</Text>
        <Button kind="secondary" icon="key-round" text={t('twoFactor.openApp')} onPress={() => account.openAuthenticatorApp(adding.link)} />
        <List><InfoRow name={t('twoFactor.secret')} value={adding.secret.replace(/(.{4})(?=.)/g, '$1 ')} /></List>
        <Field label={t('login.code')} kind="code" value={code} onChange={setCode} error={codeError} />
        <Button text={t('login.confirm')} onPress={async () => {
          if (!/^\d{6}$/.test(code)) return setCodeError(t('login.codeShort'));
          const result = await account.confirmCode(code, adding.id);
          if (result.problem) return setCodeError(t(`cloud.${result.problem}`));
          setAdding(null);
          setCode('');
          setCodeError(null);
          live.reload();
        }} />
        <Button kind="ghost" text={t('common.cancel')} onPress={async () => {
          await account.removeAuthenticator(adding.id);
          setAdding(null);
        }} />
      </>
    );
  }
  return (
    <>
      <Text tone="text2">{t(list.length ? 'twoFactor.isOn' : 'twoFactor.how')}</Text>
      {list.length ? (
        <List>
          {list.map((a) => (
            <NavRow key={a.id} icon="smartphone" chevron={false} danger={removing === a.id} name={removing === a.id ? t('twoFactor.removeSure', { name: a.name }) : a.name} sub={t('twoFactor.added', { when: format.when(a.addedAt) })} onPress={async () => {
              if (removing !== a.id) return setRemoving(a.id);
              setProblem((await account.removeAuthenticator(a.id)).problem ?? null);
              setRemoving(null);
              live.reload();
            }} />
          ))}
        </List>
      ) : null}
      <Note text={t('twoFactor.noRecovery')} icon="triangle-alert" />
      {problem ? <FieldError text={t(`cloud.${problem}`)} /> : null}
      <Button text={t(list.length ? 'twoFactor.addSecond' : 'twoFactor.turnOn')} onPress={async () => {
        const result = await account.addAuthenticator(t('twoFactor.name', { n: list.length + 1 }));
        if (result.problem) setProblem(result.problem);
        else setAdding(result.ok);
      }} />
    </>
  );
}
