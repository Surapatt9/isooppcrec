// ข้อมูลส่วนตัวที่ใช้คำนวณ ทุกช่องเว้นว่างได้
import { useState } from 'react';
import { View } from 'react-native';

import { useDisplay, useFormat, useT } from '@/i18n';
import { FORM_LIMITS, saveBody, type SaveProblem } from '@/queries/useManualEntry';
import { birthYears, changeProfile, HEIGHT_RANGE, readBirthYear, type Profile } from '@/queries/useSettings';
import { toUtc } from '@/engine/time';
import { Button } from '../Button';
import { Segmented } from '../Choice';
import { Field, parseNumber } from '../Field';
import { Note } from '../Notice';
import { Text } from '../Text';
import { KG_PER_LB } from './BodyForm';
import { FormProblem } from './FormProblem';

const SEXES = ['female', 'male', 'not_specified'] as const;

export function PersonForm({ profile, onDone, withName = false, withWeight = false, saveText }: {
  profile: Profile; onDone: () => void; withName?: boolean; withWeight?: boolean; saveText?: string;
}) {
  const t = useT();
  const format = useFormat();
  const { weight: unit, calendar } = useDisplay();
  const [name, setName] = useState(profile.displayName ?? '');
  const [sex, setSex] = useState<(typeof SEXES)[number]>(profile.sex ?? 'not_specified');
  const [year, setYear] = useState(profile.birthYear ? String(format.yearOf(profile.birthYear)) : '');
  const [height, setHeight] = useState(profile.heightCm ? String(profile.heightCm) : '');
  const [weight, setWeight] = useState('');
  const [errors, setErrors] = useState<{ year?: string; height?: string; weight?: string }>({});
  const [problem, setProblem] = useState<SaveProblem>(null);
  const perKg = unit === 'lb' ? 1 / KG_PER_LB : 1;

  const save = async () => {
    const birthYear = year.trim() ? readBirthYear(parseNumber(year)) : null;
    const heightCm = height.trim() ? parseNumber(height) : null;
    const kg = weight.trim() ? (parseNumber(weight) ?? NaN) / perKg : null;
    const [low, high] = HEIGHT_RANGE;
    const [minKg, maxKg] = FORM_LIMITS.weight;
    const next: typeof errors = {};
    if (year.trim() && birthYear === null) next.year = t('profile.checkYear', { first: format.yearOf(birthYears()[0]), last: format.yearOf(birthYears()[1]) });
    if (height.trim() && !(heightCm !== null && heightCm >= low && heightCm <= high)) next.height = t('profile.checkHeight', { min: low, max: high });
    if (kg !== null && !(kg >= minKg && kg <= maxKg)) next.weight = t('body.weightRange', { min: format.number(minKg * perKg), max: format.number(maxKg * perKg), unit: format.unitName(unit) });
    setErrors(next);
    if (Object.keys(next).length) return;
    try {
      await changeProfile({ ...(withName ? { displayName: name.trim() || null } : {}), sex, birthYear, heightCm });
    } catch {
      return setProblem('failed');
    }
    const result = kg === null ? null : await saveBody({ weightKg: Number(kg.toFixed(2)), bodyFat: null, at: toUtc(Date.now()) });
    if (result) setProblem(result);
    else onDone();
  };

  return (
    <>
      {withName ? <Field label={t('profile.name')} value={name} onChange={setName} placeholder={t('profile.nameHint')} /> : null}
      <View style={{ gap: 8 }}>
        <Text kind="caption" weight={500} tone="text2">{t('profile.sex')}</Text>
        <Segmented label={t('profile.sex')} options={SEXES.map((s) => ({ value: s, label: t(`sex.${s}`) }))} value={sex} onChange={setSex} />
      </View>
      <Field label={t(calendar === 'buddhist' ? 'profile.birthYearBe' : 'profile.birthYearCe')} kind="whole" value={year} onChange={(v) => { setYear(v); setErrors({ ...errors, year: undefined }); }} placeholder={t('form.example', { value: format.yearOf(1992) })} error={errors.year} />
      <Field label={t('type.height')} kind="decimal" unit={t('unit.cm')} value={height} onChange={(v) => { setHeight(v); setErrors({ ...errors, height: undefined }); }} placeholder={t('form.example', { value: 168 })} error={errors.height} />
      {withWeight ? <Field label={t('type.weight')} kind="decimal" unit={format.unitName(unit)} value={weight} onChange={(v) => { setWeight(v); setErrors({ ...errors, weight: undefined }); }} placeholder={t('form.example', { value: unit === 'kg' ? '64.2' : '141.5' })} error={errors.weight} /> : null}
      <Note text={t(withWeight ? 'profile.sameAsGBand' : 'profile.alsoGBand')} />
      <FormProblem problem={problem} onLeave={onDone} />
      <Button text={saveText ?? t('common.save')} onPress={save} />
    </>
  );
}
