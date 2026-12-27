// บันทึกความดันจากเครื่องวัดแบบพันต้นแขน
import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/i18n';
import { FORM_LIMITS, savePressure, type SaveProblem } from '@/queries/useManualEntry';
import { pressureOf } from '@/queries/useMetric';
import { Button } from '../Button';
import { Field, FieldError, parseNumber } from '../Field';
import { Note } from '../Notice';
import type { FormProps } from './EntrySheet';
import { FormProblem } from './FormProblem';
import { startWhen, WhenField, whenUtc } from './WhenField';

export function BloodPressureForm({ edited, onDone }: FormProps) {
  const t = useT();
  const old = edited && pressureOf(edited);
  const [upper, setUpper] = useState(old ? String(old.systolic) : '');
  const [lower, setLower] = useState(old ? String(old.diastolic) : '');
  const [when, setWhen] = useState(() => startWhen(edited));
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<SaveProblem>(null);

  const save = async () => {
    const systolic = parseNumber(upper);
    const diastolic = parseNumber(lower);
    const { systolic: s, diastolic: d } = FORM_LIMITS.pressure;
    const possible =
      systolic !== null && diastolic !== null && systolic >= s[0] && systolic <= s[1] && diastolic >= d[0] && diastolic <= d[1] && systolic > diastolic;
    if (!possible) return setError(t('pressure.check', { sMin: s[0], sMax: s[1], dMin: d[0], dMax: d[1] }));
    setError(null);
    const at = whenUtc(when);
    if (!at) return setProblem('bad_time');
    const result = await savePressure({ systolic: Math.round(systolic), diastolic: Math.round(diastolic), at, edited });
    if (result) setProblem(result);
    else onDone();
  };

  return (
    <>
      <Note text={t('pressure.how')} />
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Field label={t('pressure.upper')} kind="whole" value={upper} onChange={(v) => { setUpper(v); setError(null); }} placeholder={t('form.example', { value: '118' })} /></View>
        <View style={{ flex: 1 }}><Field label={t('pressure.lower')} kind="whole" value={lower} onChange={(v) => { setLower(v); setError(null); }} placeholder={t('form.example', { value: '76' })} /></View>
      </View>
      {error ? <FieldError text={error} /> : null}
      <WhenField value={when} onChange={setWhen} />
      <FormProblem problem={problem} onLeave={onDone} />
      <Button text={t('common.save')} onPress={save} />
    </>
  );
}
