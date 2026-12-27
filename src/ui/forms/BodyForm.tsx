// บันทึกน้ำหนักและไขมัน กรอกอย่างเดียวก็ได้ แก้ไขรายการเดิมจะเห็นเฉพาะค่านั้น
import { useState } from 'react';

import { useDisplay, useFormat, useT } from '@/i18n';
import { FORM_LIMITS, saveBody, type SaveProblem } from '@/queries/useManualEntry';
import { Button } from '../Button';
import { Field, FieldError, parseNumber } from '../Field';
import type { FormProps } from './EntrySheet';
import { FormProblem } from './FormProblem';
import { startWhen, WhenField, whenUtc } from './WhenField';

export const KG_PER_LB = 0.45359237;

export function BodyForm({ edited, onDone }: FormProps) {
  const t = useT();
  const { weight: unit } = useDisplay();
  const format = useFormat();
  const perKg = unit === 'lb' ? 1 / KG_PER_LB : 1;
  const start = (type: 'weight' | 'body_fat') =>
    edited?.dataType === type && edited.value !== null ? String(Number((edited.value * (type === 'weight' ? perKg : 1)).toFixed(1))) : '';
  const [weight, setWeight] = useState(start('weight'));
  const [fat, setFat] = useState(start('body_fat'));
  const [when, setWhen] = useState(() => startWhen(edited));
  const [errors, setErrors] = useState<{ weight?: string; fat?: string; both?: string }>({});
  const [problem, setProblem] = useState<SaveProblem>(null);

  const save = async () => {
    const kg = weight.trim() ? (parseNumber(weight) ?? NaN) / perKg : null;
    const percent = fat.trim() ? (parseNumber(fat) ?? NaN) : null;
    const [minKg, maxKg] = FORM_LIMITS.weight;
    const [minFat, maxFat] = FORM_LIMITS.bodyFat;
    const next: typeof errors = {};
    if (kg === null && percent === null) next.both = t('body.needOne');
    if (kg !== null && !(kg >= minKg && kg <= maxKg)) {
      next.weight = t('body.weightRange', { min: format.number(minKg * perKg), max: format.number(maxKg * perKg), unit: format.unitName(unit) });
    }
    if (percent !== null && !(percent >= minFat && percent <= maxFat)) next.fat = t('body.fatRange', { min: minFat, max: maxFat });
    setErrors(next);
    if (Object.keys(next).length) return;
    const at = whenUtc(when);
    if (!at) return setProblem('bad_time');
    // หน่วยปอนด์เก็บเป็นกิโลกรัม ปัดที่ 0.01 เพื่อให้แปลงกลับได้เลขเดิม
    const result = await saveBody({ weightKg: kg === null ? null : Number(kg.toFixed(2)), bodyFat: percent, at, edited });
    if (result) setProblem(result);
    else onDone();
  };

  return (
    <>
      {edited?.dataType === 'body_fat' ? null : (
        <Field label={t('type.weight')} kind="decimal" unit={format.unitName(unit)} value={weight} onChange={(v) => { setWeight(v); setErrors({ fat: errors.fat }); }} placeholder={t('form.example', { value: unit === 'kg' ? '64.2' : '141.5' })} error={errors.weight} />
      )}
      {edited?.dataType === 'weight' ? null : (
        <Field label={t(edited ? 'type.body_fat' : 'body.fatOptional')} kind="decimal" unit="%" value={fat} onChange={(v) => { setFat(v); setErrors({ weight: errors.weight }); }} placeholder={t('form.example', { value: '24.1' })} error={errors.fat} />
      )}
      {errors.both ? <FieldError text={errors.both} /> : null}
      <WhenField value={when} onChange={setWhen} />
      <FormProblem problem={problem} onLeave={onDone} />
      <Button text={t('common.save')} onPress={save} />
    </>
  );
}
