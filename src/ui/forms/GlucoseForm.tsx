// บันทึกน้ำตาลจากเครื่องตรวจ เก็บตามหน่วยที่กรอก ไม่แปลงค่าที่วัด
import { useState } from 'react';
import { View } from 'react-native';

import { useDisplay, useFormat, useT } from '@/i18n';
import { FORM_LIMITS, saveGlucose, type MealContext, type SaveProblem } from '@/queries/useManualEntry';
import { glucoseOf } from '@/queries/useMetric';
import { Button } from '../Button';
import { Chips, Segmented } from '../Choice';
import { Field, parseNumber } from '../Field';
import { Text } from '../Text';
import type { FormProps } from './EntrySheet';
import { FormProblem } from './FormProblem';
import { startWhen, WhenField, whenUtc } from './WhenField';

type Unit = 'mg/dL' | 'mmol/L';
const MEALS: readonly MealContext[] = ['fasting', 'before_meal', 'after_meal', 'bedtime', 'unknown'];

export function GlucoseForm({ edited, onDone }: FormProps) {
  const t = useT();
  const display = useDisplay();
  const format = useFormat();
  const [unit, setUnit] = useState<Unit>((edited?.unit as Unit | undefined) ?? display.glucose);
  const [text, setText] = useState(edited?.value == null ? '' : String(edited.value));
  const [meal, setMeal] = useState<MealContext>(edited ? glucoseOf(edited).meal_context : 'unknown');
  const [when, setWhen] = useState(() => startWhen(edited));
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<SaveProblem>(null);

  const save = async () => {
    const value = parseNumber(text);
    const [min, max] = FORM_LIMITS.glucose[unit];
    if (value === null || value < min || value > max) {
      const digits = unit === 'mmol/L' ? 1 : 0;
      return setError(t('glucose.outOfRange', { min: format.number(min, digits), max: format.number(max, digits), unit }));
    }
    setError(null);
    const at = whenUtc(when);
    if (!at) return setProblem('bad_time');
    const result = await saveGlucose({ value, unit, meal, at, edited });
    if (result) setProblem(result);
    else onDone();
  };

  return (
    <>
      <Segmented label={t('form.unit')} options={[{ value: 'mg/dL', label: 'mg/dL' }, { value: 'mmol/L', label: 'mmol/L' }]} value={unit} onChange={(u) => { setUnit(u); setError(null); }} />
      <Field label={t('glucose.value')} kind="decimal" unit={unit} value={text} onChange={(v) => { setText(v); setError(null); }} placeholder={t('form.example', { value: unit === 'mg/dL' ? '98' : '5.4' })} error={error} onSubmit={save} />
      <View style={{ gap: 8 }}>
        <Text kind="caption" weight={500} tone="text2">{t('glucose.meal')}</Text>
        <Chips label={t('glucose.meal')} options={MEALS.map((m) => ({ value: m, label: t(`meal.${m}`) }))} value={meal} onChange={setMeal} />
      </View>
      <WhenField value={when} onChange={setWhen} />
      <FormProblem problem={problem} onLeave={onDone} />
      <Button text={t('common.save')} onPress={save} />
    </>
  );
}
