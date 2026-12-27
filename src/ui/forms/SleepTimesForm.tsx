// กรอกเวลาเข้านอนและตื่น ได้เวลาบนเตียง ไม่ใช่เวลาหลับจริง
import { useState } from 'react';

import { localDay, minuteOfDay, minutesBetween, phoneTimezone } from '@/engine/time';
import { useFormat, useT } from '@/i18n';
import { clock, saveSleep, sleepTimes, type SaveProblem } from '@/queries/useManualEntry';
import { useNow } from '@/queries/useLive';
import { Button } from '../Button';
import { Note } from '../Notice';
import { StepperRow } from '../Stepper';
import { Text } from '../Text';
import type { FormProps } from './EntrySheet';
import { FormProblem } from './FormProblem';

/** นาทีเทียบกับเที่ยงคืนของวันที่ตื่น */
const BED = { min: -300, max: 180, start: -60 };
const WAKE = { min: 240, max: 720, start: 420 };

export function SleepTimesForm({ edited, day, onDone }: FormProps) {
  const t = useT();
  const format = useFormat();
  const now = useNow();
  const wakeDay = edited?.measuredEndAt ? localDay(edited.measuredEndAt, edited.timezone) : (day ?? localDay(now, phoneTimezone()));
  const wokeAt = edited?.measuredEndAt ? minuteOfDay(edited.measuredEndAt, edited.timezone) : WAKE.start;
  const [wake, setWake] = useState(wokeAt);
  const [bed, setBed] = useState(edited?.measuredEndAt ? wokeAt - minutesBetween(edited.measuredAt, edited.measuredEndAt) : BED.start);
  const [problem, setProblem] = useState<SaveProblem>(null);
  const times = sleepTimes(wakeDay, bed, wake);

  const save = async () => {
    if (!times) return setProblem('bad_time');
    const result = await saveSleep({ bed: times.bed, wake: times.wake, edited });
    if (result) setProblem(result);
    else onDone();
  };

  return (
    <>
      <Text kind="support" tone="text2">{t('sleep.nightOf', { day: format.nameOfDay(wakeDay) })}</Text>
      <StepperRow what={t('sleep.bedTime')} value={bed} min={Math.min(BED.min, bed)} max={Math.max(BED.max, bed)} step={15} show={clock} onChange={setBed} />
      <StepperRow what={t('sleep.wakeTime')} value={wake} min={Math.min(WAKE.min, wake)} max={Math.max(WAKE.max, wake)} step={15} show={clock} onChange={setWake} />
      {times ? <Note text={t('sleep.manualTotal', { length: format.duration(times.minutes) })} icon="pencil" /> : null}
      <FormProblem problem={problem} onLeave={onDone} />
      <Button text={t('common.save')} onPress={save} />
    </>
  );
}
