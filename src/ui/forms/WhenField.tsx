// วันและเวลาที่วัด ค่าเริ่มต้นคือตอนนี้ เลือกย้อนหลังได้
import { View } from 'react-native';

import type { HealthRecord } from '@/engine/record';
import { addDays, localDay, minuteOfDay, phoneTimezone, toUtc, type IsoUtc, type LocalDay } from '@/engine/time';
import { useFormat, useT } from '@/i18n';
import { atLocal, clock } from '@/queries/useManualEntry';
import { useNow } from '@/queries/useLive';
import { Segmented } from '../Choice';
import { StepperRow } from '../Stepper';
import { Text } from '../Text';

export interface When {
  now: boolean;
  day: LocalDay;
  minutes: number;
  timezone: string;
}
const STEP = 5;
const BACK_DAYS = 366;

export function startWhen(edited?: Pick<HealthRecord, 'measuredAt' | 'timezone'>, step = STEP): When {
  const timezone = edited?.timezone ?? phoneTimezone();
  const at = edited?.measuredAt ?? toUtc(Date.now());
  const minutes = minuteOfDay(at, timezone);
  // เวลาเดิมของรายการที่แก้ต้องไม่ขยับเอง
  return { now: !edited, day: localDay(at, timezone), minutes: edited ? minutes : Math.floor(minutes / step) * step, timezone };
}

export const whenUtc = (w: When): IsoUtc | null => (w.now ? toUtc(Date.now()) : atLocal(w.day, w.minutes, w.timezone));

/** ปุ่มเพิ่มลดวันและเวลา ใช้ร่วมกันในทุกแบบฟอร์ม */
export function DayAndTime({ value, onChange, timeLabel, step = STEP }: { value: When; onChange: (when: When) => void; timeLabel: string; step?: number }) {
  const t = useT();
  const format = useFormat();
  const today = localDay(useNow(), value.timezone);
  const back = Math.round((Date.parse(today) - Date.parse(value.day)) / 86_400_000);
  return (
    <View style={{ gap: 12 }}>
      <StepperRow
        what={t('form.day')} value={-back} min={-Math.max(BACK_DAYS, back)} max={0} step={1}
        show={() => format.nameOfDay(value.day)}
        onChange={(shift) => onChange({ ...value, day: addDays(today, shift) })}
      />
      <StepperRow
        what={timeLabel} value={value.minutes} min={0} max={1440 - step} step={step}
        show={clock} onChange={(minutes) => onChange({ ...value, minutes })}
      />
    </View>
  );
}

export function WhenField({ value, onChange }: { value: When; onChange: (when: When) => void }) {
  const t = useT();
  return (
    <View style={{ gap: 12 }}>
      <Text kind="caption" weight={500} tone="text2">{t('form.when')}</Text>
      <Segmented
        label={t('form.when')}
        options={[{ value: 'now', label: t('form.now') }, { value: 'pick', label: t('form.pickTime') }]}
        value={value.now ? 'now' : 'pick'}
        onChange={(v) => onChange(v === 'now' ? { ...value, now: true } : { ...startWhen(), now: false })}
      />
      {value.now ? null : <DayAndTime value={value} onChange={onChange} timeLabel={t('form.time')} />}
    </View>
  );
}
