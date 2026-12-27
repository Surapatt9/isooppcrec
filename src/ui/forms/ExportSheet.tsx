// ส่งออกเป็น CSV, PDF หรือไฟล์สำรองเข้ารหัส ผู้ใช้เลือกที่เก็บเองผ่านหน้าแชร์ของมือถือ
import { useState } from 'react';

import { useT } from '@/i18n';
import { exportBackup, exportRecords, PASSPHRASE_MIN, type Kind } from '@/queries/useHistory';
import { Button } from '../Button';
import { List, NavRow } from '../Card';
import { Segmented } from '../Choice';
import { Field, FieldError } from '../Field';
import { Note } from '../Notice';
import { Sheet } from '../Sheet';

export function ExportSheet({ open, kind, onClose }: { open: boolean; /** ไม่ระบุคือทุกหมวด */ kind?: Kind; onClose: () => void }) {
  const t = useT();
  const [scope, setScope] = useState<'kind' | 'all'>(kind ? 'kind' : 'all');
  const [backup, setBackup] = useState(false);
  const [problem, setProblem] = useState<'nothing' | 'failed' | null>(null);
  const close = () => {
    setBackup(false);
    setProblem(null);
    onClose();
  };
  const run = (format: 'csv' | 'pdf') => async () => {
    setProblem(null);
    try {
      if (await exportRecords(scope === 'kind' && kind ? kind : 'all', format)) close();
      else setProblem('nothing');
    } catch {
      setProblem('failed');
    }
  };
  if (backup) return <Sheet open={open} title={t('export.setPassword')} onClose={close}><BackupForm onDone={close} /></Sheet>;
  return (
    <Sheet open={open} title={t('export.title')} onClose={close}>
      {kind ? <Segmented label={t('export.scope')} options={[{ value: 'kind', label: t(`kind.${kind}`) }, { value: 'all', label: t('export.all') }]} value={scope} onChange={setScope} /> : null}
      <List>
        <NavRow icon="file-text" name="CSV" sub={t('export.csv')} onPress={run('csv')} />
        <NavRow icon="file-text" name="PDF" sub={t('export.pdf')} onPress={run('pdf')} />
        <NavRow icon="lock" name={t('export.backup')} sub={t('export.backupSub')} onPress={() => setBackup(true)} />
      </List>
      {problem ? <FieldError text={t(`export.${problem}`)} /> : null}
      <Note text={t('export.notEncrypted')} icon="triangle-alert" />
    </Sheet>
  );
}

function BackupForm({ onDone }: { onDone: () => void }) {
  const t = useT();
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [errors, setErrors] = useState<{ first?: string; second?: string; file?: string }>({});
  const make = async () => {
    const next: typeof errors = {};
    if ([...first.normalize('NFC')].length < PASSPHRASE_MIN) next.first = t('export.passwordShort', { n: PASSPHRASE_MIN });
    else if (first.normalize('NFC') !== second.normalize('NFC')) next.second = t('export.passwordDiffers');
    setErrors(next);
    if (Object.keys(next).length) return;
    try {
      await exportBackup(first);
      onDone();
    } catch {
      setErrors({ file: t('export.failed') });
    }
  };
  return (
    <>
      <Field label={t('export.password')} kind="newPassword" value={first} onChange={(v) => { setFirst(v); setErrors({}); }} hint={t('export.passwordHint', { n: PASSPHRASE_MIN })} error={errors.first} />
      <Field label={t('export.passwordAgain')} kind="newPassword" value={second} onChange={(v) => { setSecond(v); setErrors({ first: errors.first }); }} error={errors.second} onSubmit={make} />
      <Note text={t('export.passwordLost')} icon="triangle-alert" />
      {errors.file ? <FieldError text={errors.file} /> : null}
      <Button text={t('export.make')} icon="lock" onPress={make} />
    </>
  );
}
