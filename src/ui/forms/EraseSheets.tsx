// ลบบางส่วนและลบทั้งหมด ทั้งสองแบบบอกจำนวนหรือผลก่อน และต้องยืนยันอีกครั้ง
import { useState } from 'react';
import { View } from 'react-native';

import { useFormat, useT } from '@/i18n';
import { account } from '@/queries/useAccount';
import { useCategories, type Kind } from '@/queries/useHistory';
import { erase } from '@/queries/usePrivacy';
import { restartApp } from '@/queries/useStartup';
import { Button } from '../Button';
import { CheckChips, Segmented } from '../Choice';
import { Field, FieldError } from '../Field';
import { Note, showSnack } from '../Notice';
import { Sheet } from '../Sheet';
import { Text } from '../Text';

const RANGES = [30, 90, 0] as const;

export function EraseSomeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return <Sheet open={open} title={t('privacy.eraseSome')} onClose={onClose}><EraseSome onDone={onClose} /></Sheet>;
}

function EraseSome({ onDone }: { onDone: () => void }) {
  const t = useT();
  const format = useFormat();
  const list = (useCategories().data ?? []).filter((c) => c.records);
  const [kinds, setKinds] = useState<Kind[]>([]);
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const choice = { kinds, days: days || null };
  const rangeName = (d: number) => (d ? t('erase.last', { n: d }) : t('erase.everything'));

  if (!list.length) return <Text kind="support" tone="text2">{t('erase.nothing')}</Text>;
  if (count !== null) {
    return (
      <>
        <Text kind="label">{t('erase.summary', { n: format.number(count), kinds: kinds.map((k) => t(`kind.${k}`)).join(', '), range: rangeName(days) })}</Text>
        <Note text={t('erase.final')} icon="triangle-alert" />
        {error ? <FieldError text={error} /> : null}
        <Button kind="danger" icon="trash-2" text={t('erase.do')} disabled={!count} onPress={async () => {
          try {
            showSnack(t('erase.done', { n: format.number(await erase.run(choice)) }));
            onDone();
          } catch {
            setError(t('state.saveFailed'));
          }
        }} />
        <Button kind="secondary" text={t('erase.back')} onPress={() => setCount(null)} />
      </>
    );
  }
  return (
    <>
      <View style={{ gap: 8 }}>
        <Text kind="caption" weight={500} tone="text2">{t('erase.kinds')}</Text>
        <CheckChips label={t('erase.kinds')} options={list.map((c) => ({ value: c.kind, label: t(`kind.${c.kind}`) }))} values={kinds} onChange={setKinds} />
      </View>
      <View style={{ gap: 8 }}>
        <Text kind="caption" weight={500} tone="text2">{t('erase.range')}</Text>
        <Segmented label={t('erase.range')} options={RANGES.map((d) => ({ value: d, label: rangeName(d) }))} value={days} onChange={setDays} />
      </View>
      {error ? <FieldError text={error} /> : null}
      <Button text={t('common.next')} onPress={async () => {
        if (!kinds.length) return setError(t('erase.pickOne'));
        setError(null);
        setCount(await erase.count(choice));
      }} />
    </>
  );
}

export function EraseAllSheet({ open, withAccount, onClose }: { open: boolean; withAccount: boolean; onClose: () => void }) {
  const t = useT();
  return <Sheet open={open} title={t(withAccount ? 'privacy.eraseAll' : 'privacy.eraseAllLocal')} onClose={onClose}><EraseAll withAccount={withAccount} /></Sheet>;
}

function EraseAll({ withAccount }: { withAccount: boolean }) {
  const t = useT();
  const word = t('eraseAll.word');
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <>
      <Text tone="text2">{t(withAccount ? 'eraseAll.what' : 'eraseAll.whatLocal')}</Text>
      <Note text={t('erase.final')} icon="triangle-alert" />
      <Field label={t('eraseAll.type', { word })} value={typed} onChange={(v) => { setTyped(v); setError(null); }} error={error} />
      {problem ? <FieldError text={problem} /> : null}
      <Button kind="danger" icon="trash-2" text={t('erase.do')} onPress={async () => {
        if (typed.trim().toLowerCase() !== word.toLowerCase()) return setError(t('eraseAll.typeError', { word }));
        setError(null);
        const result = await account.deleteEverything();
        if (result.problem) return setProblem(`${t(`cloud.${result.problem}`)} ${t('eraseAll.nothingErased')}`);
        await restartApp();
      }} />
    </>
  );
}
