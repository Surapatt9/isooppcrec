// ปรับเป้าหมายต่อวัน ใช้จากหน้ากิจกรรม โปรไฟล์ และการตั้งค่า บันทึกทันทีที่กด
import { useT, useFormat } from '@/i18n';
import { changeGoals, type Goals } from '@/queries/useSettings';
import { Sheet } from '../Sheet';
import { StepperRow } from '../Stepper';

const LIMITS = {
  steps: { min: 2000, max: 30000, step: 500 }, sleepMinutes: { min: 300, max: 600, step: 15 },
  activeMinutes: { min: 10, max: 180, step: 5 }, activeCalories: { min: 100, max: 1500, step: 50 },
} as const;
export const GOAL_NAMES = ['steps', 'sleepMinutes', 'activeMinutes', 'activeCalories'] as const satisfies readonly (keyof Goals)[];

/** ข้อความของเป้าหมายหนึ่งข้อ เช่น 10,000 ก้าว */
export function useGoalText(): (name: keyof Goals, value: number) => string {
  const t = useT();
  const format = useFormat();
  return (name, value) =>
    name === 'steps' ? `${format.number(value)} ${t('unit.count')}` : name === 'activeCalories' ? `${format.number(value)} ${t('unit.kcal')}` : format.duration(value);
}

export function GoalSteppers({ goals, only = GOAL_NAMES }: { goals: Goals; only?: readonly (keyof Goals)[] }) {
  const t = useT();
  const format = useFormat();
  const text = useGoalText();
  return only.map((name) => (
    <StepperRow key={name} what={t(`goal.${name}`)} value={goals[name]} {...LIMITS[name]} show={(v) => (name === 'steps' ? format.number(v) : text(name, v))} onChange={(v) => void changeGoals({ [name]: v })} />
  ));
}

export function GoalsSheet({ open, goals, only, onClose }: { open: boolean; goals: Goals; only?: readonly (keyof Goals)[]; onClose: () => void }) {
  const t = useT();
  return <Sheet open={open} title={t('goal.title')} onClose={onClose}><GoalSteppers goals={goals} only={only} /></Sheet>;
}
