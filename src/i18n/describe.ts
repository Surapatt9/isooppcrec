// คำอธิบายสั้นของหนึ่งระเบียน ใช้เหมือนกันในทุกรายการ การค้นหา และการอ่านออกเสียง
import type { Details, HealthRecord } from '../engine/record';
import { minutesBetween } from '../engine/time';
import type { Format, Shown } from './format';
import type { TextKey, Translate } from './index';

export interface Described {
  name: string;
  shown: Shown;
  /** รายละเอียดเสริม เช่น ก่อนอาหาร หรือช่วงเวลา */
  detail: string | null;
}

export function describe(r: HealthRecord, t: Translate, format: Format): Described {
  const name = t(`type.${r.dataType}`);
  const range = r.measuredEndAt ? `${format.time(r.measuredAt, r.timezone)}–${format.time(r.measuredEndAt, r.timezone)}` : null;
  switch (r.dataType) {
    case 'blood_pressure': {
      const d = r.details as Details['blood_pressure_records'];
      return { name, shown: { value: `${d.systolic}/${d.diastolic}`, unit: format.unitName('mmHg') }, detail: null };
    }
    case 'workout': {
      const d = r.details as Details['workout_records'];
      const key = `sport.${d.sport}` as TextKey;
      const sport = t(key);
      // กีฬาจากแพลตฟอร์มอื่นอาจไม่อยู่ในรายชื่อของแอป
      return { name: sport === key ? d.sport : sport, shown: { value: format.number(d.duration_seconds / 60), unit: format.unitName('min') }, detail: range };
    }
    case 'sleep_session': {
      const d = r.details as Details['sleep_records'];
      const minutes = d.asleep_minutes ?? (r.measuredEndAt ? minutesBetween(r.measuredAt, r.measuredEndAt) : 0);
      return { name: d.asleep_minutes === null ? t('sleep.inBed') : name, shown: { value: format.clockLength(minutes), unit: format.unitName('hour') }, detail: range };
    }
    case 'blood_glucose': {
      const d = r.details as Details['blood_glucose_records'];
      return { name, shown: format.value(r.dataType, r.value!, r.unit), detail: t(`meal.${d.meal_context}`) };
    }
    case 'ecg':
      return { name, shown: { value: '', unit: '' }, detail: range };
    case 'hrv': {
      const d = r.details as Details['hrv_records'];
      return { name: `${name} (${d.method.toUpperCase()})`, shown: r.value === null ? { value: '–', unit: '' } : format.value(r.dataType, r.value, r.unit), detail: null };
    }
    default:
      return { name, shown: r.value === null ? { value: '–', unit: '' } : format.value(r.dataType, r.value, r.unit), detail: null };
  }
}
