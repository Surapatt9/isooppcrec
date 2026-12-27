// บันทึกการออกกำลังกาย ถามก่อนเมื่อเวลาทับกับกิจกรรมที่มีอยู่ เพื่อไม่ให้นับซ้ำ
import { useState } from 'react';
import { View } from 'react-native';

import { useFormat, useT } from '@/i18n';
import { describe } from '@/i18n/describe';
import { overlappingWorkout, saveWorkout, SPORTS, type HealthRecord, type SaveProblem, type Sport } from '@/queries/useManualEntry';
import { workoutOf } from '@/queries/useMetric';
import { Button } from '../Button';
import { Chips } from '../Choice';
import { Banner } from '../Notice';
import { StepperRow } from '../Stepper';
import { Text } from '../Text';
import type { FormProps } from './EntrySheet';
import { FormProblem } from './FormProblem';
import { DayAndTime, startWhen, whenUtc, type When } from './WhenField';

const isSport = (name: string): name is Sport => (SPORTS as readonly string[]).includes(name);

export function WorkoutForm({ edited, onDone }: FormProps) {
  const t = useT();
  const format = useFormat();
  const old = edited && workoutOf(edited);
  const [sport, setSport] = useState<Sport>(old && isSport(old.sport) ? old.sport : 'walking');
  const [minutes, setMinutes] = useState(old ? Math.max(1, Math.round(old.duration_seconds / 60)) : 30);
  const [when, setWhen] = useState<When>(() => {
    if (edited) return startWhen(edited);
    // เริ่มก่อนหน้านี้ 30 นาที เพื่อให้กิจกรรมที่เพิ่งจบบันทึกได้ทันที
    const start = startWhen({ measuredAt: new Date(Date.now() - 30 * 60_000).toISOString(), timezone: startWhen().timezone }, 15);
    return { ...start, minutes: Math.floor(start.minutes / 15) * 15 };
  });
  const [overlap, setOverlap] = useState<HealthRecord | null>(null);
  const [problem, setProblem] = useState<SaveProblem>(null);

  const save = async (evenIfOverlaps: boolean) => {
    const at = whenUtc({ ...when, now: false });
    if (!at) return setProblem('bad_time');
    const same = evenIfOverlaps ? null : await overlappingWorkout(at, minutes, edited?.id);
    setOverlap(same);
    if (same) return;
    const result = await saveWorkout({ sport, minutes, at, edited });
    if (result) setProblem(result);
    else onDone();
  };
  const known = overlap && describe(overlap, t, format);

  return (
    <>
      <View style={{ gap: 8 }}>
        <Text kind="caption" weight={500} tone="text2">{t('workout.kind')}</Text>
        <Chips label={t('workout.kind')} options={SPORTS.map((s) => ({ value: s, label: t(`sport.${s}`) }))} value={sport} onChange={setSport} />
      </View>
      <StepperRow what={t('workout.length')} value={minutes} min={5} max={300} step={5} show={(m) => `${m} ${t('unit.min')}`} onChange={setMinutes} />
      <DayAndTime value={when} step={15} timeLabel={t('workout.start')} onChange={(w) => { setWhen(w); setOverlap(null); }} />
      {known ? (
        <Banner title={t('workout.overlap', { name: known.name, time: known.detail ?? '' })} body={t('workout.overlapWhy')}>
          <Button text={t('workout.saveAnyway')} kind="secondary" small style={{ marginTop: 8 }} onPress={() => save(true)} />
        </Banner>
      ) : null}
      <FormProblem problem={problem} onLeave={onDone} />
      <Button text={t('common.save')} onPress={() => save(false)} />
    </>
  );
}
