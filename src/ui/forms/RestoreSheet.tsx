// กู้คืนจากไฟล์สำรอง: เลือกไฟล์ ใส่รหัส ดูว่าในไฟล์มีอะไร แล้วยืนยันก่อนแทนที่
import { useState } from 'react';

import { useFormat, useT } from '@/i18n';
import { restore, type RestoreStep } from '@/queries/usePrivacy';
import { openApp } from '@/queries/useStartup';
import { Button } from '../Button';
import { InfoRow, List } from '../Card';
import { Field, FieldError } from '../Field';
import { Note, showSnack } from '../Notice';
import { Sheet } from '../Sheet';
import { Text } from '../Text';

type Picked = Extract<RestoreStep, { file: unknown }>;

export function RestoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return <Sheet open={open} title={t('restore.title')} onClose={onClose}><Restore onDone={onClose} /></Sheet>;
}

function Restore({ onDone }: { onDone: () => void }) {
  const t = useT();
  const format = useFormat();
  const [file, setFile] = useState<Picked['file'] | null>(null);
  const [password, setPassword] = useState('');
  const [info, setInfo] = useState<Picked['info'] | null>(null);
  const [problem, setProblem] = useState<Extract<RestoreStep, { problem: unknown }>['problem'] | null>(null);

  const pick = async () => {
    const chosen = await restore.pick().catch(() => undefined);
    if (chosen === undefined) return setProblem('failed');
    if (!chosen) return;
    setFile(chosen);
    setInfo(null);
    setProblem(null);
  };
  const look = async () => {
    const step = await restore.inspect(file!, password);
    if ('problem' in step) return setProblem(step.problem);
    setProblem(null);
    setInfo(step.info);
  };
  const run = async () => {
    const step = await restore.run(file!, password);
    if ('problem' in step) return setProblem(step.problem);
    // ภาษา หน่วย และธีมในไฟล์สำรองต้องมีผลทันที
    await openApp();
    showSnack(t('restore.done', { n: format.number(step.info.records) }));
    onDone();
  };

  return (
    <>
      <Text tone="text2">{t('restore.how')}</Text>
      {file ? <List><InfoRow icon="file-text" name={file.name} sub={info ? t('restore.contents', { n: format.number(info.records), when: format.when(info.createdAt) }) : undefined} /></List> : null}
      {file && !info ? <Field label={t('export.password')} kind="password" value={password} onChange={setPassword} onSubmit={look} /> : null}
      {problem ? <FieldError text={t(`restore.${problem}`)} /> : null}
      {info ? <Note text={t('restore.replaces')} icon="triangle-alert" /> : null}
      {!file ? <Button icon="file-text" text={t('restore.pick')} onPress={pick} /> : info ? <Button kind="danger" text={t('restore.replace')} onPress={run} /> : <Button text={t('restore.open')} disabled={!password} onPress={look} />}
      {file ? <Button kind="ghost" text={t('restore.pickOther')} onPress={pick} /> : null}
    </>
  );
}
