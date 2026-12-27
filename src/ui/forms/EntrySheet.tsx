// แผ่นบันทึกค่าเองของทุกหน้า เปิดแบบฟอร์มให้ตรงชนิด และลบรายการเดิมได้จากที่เดียวกัน
import type { HealthRecord } from '@/engine/record';
import type { LocalDay } from '@/engine/time';
import { useT } from '@/i18n';
import { removeEntry } from '@/queries/useManualEntry';
import { Button } from '../Button';
import { Sheet } from '../Sheet';
import { FORM_FOR } from '../typeLook';
import { BloodPressureForm } from './BloodPressureForm';
import { BodyForm } from './BodyForm';
import { GlucoseForm } from './GlucoseForm';
import { SleepTimesForm } from './SleepTimesForm';
import { WorkoutForm } from './WorkoutForm';

export interface FormProps {
  edited?: HealthRecord;
  /** วันที่ตื่น ใช้กับการนอนเท่านั้น */
  day?: LocalDay;
  onDone: () => void;
}

const FORMS = { glucose: GlucoseForm, body: BodyForm, pressure: BloodPressureForm, workout: WorkoutForm, sleep: SleepTimesForm } as const;
export type FormName = keyof typeof FORMS;
export const isForm = (name: unknown): name is FormName => typeof name === 'string' && Object.hasOwn(FORMS, name);

export interface Entry {
  form: FormName;
  edited?: HealthRecord;
  day?: LocalDay;
}

/** แก้ได้เฉพาะค่าที่กรอกเอง ค่าจากอุปกรณ์และแพลตฟอร์มแก้ในแอปนี้ไม่ได้ */
export function editOf(record: HealthRecord): Entry | null {
  const form = FORM_FOR[record.dataType];
  return record.origin === 'manual' && form ? { form, edited: record } : null;
}

export function EntrySheet({ entry, onClose }: { entry: Entry | null; onClose: () => void }) {
  const t = useT();
  if (!entry) return null;
  const { form, edited, day } = entry;
  const Form = FORMS[form];
  return (
    <Sheet open title={t(edited ? `entry.edit.${form}` : `entry.new.${form}`)} onClose={onClose}>
      <Form key={edited?.id ?? form} edited={edited} day={day} onDone={onClose} />
      {edited ? (
        <Button
          text={t('entry.remove')}
          kind="danger"
          icon="trash-2"
          onPress={async () => {
            await removeEntry(edited);
            onClose();
          }}
        />
      ) : null}
    </Sheet>
  );
}
