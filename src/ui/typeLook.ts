// ไอคอน หน้าที่เปิด และแบบฟอร์มของข้อมูลแต่ละชนิด ใช้เหมือนกันทุกหน้า
import type { Href } from 'expo-router';

import type { DataType, Kind } from '@/engine/record';
import type { FormName } from './forms/EntrySheet';
import type { IconName } from './Icon';

export const TYPE_ICON: Record<DataType, IconName> = {
  heart_rate: 'heart', resting_heart_rate: 'heart', hrv: 'activity', ecg: 'heart-pulse', sleep_session: 'moon',
  steps: 'footprints', distance: 'route', active_calories: 'flame', total_calories: 'flame', active_minutes: 'timer', workout: 'dumbbell',
  weight: 'scale', body_fat: 'percent', height: 'ruler', bmi: 'scale', muscle_mass: 'scale', fat_mass: 'scale', lean_mass: 'scale',
  blood_glucose: 'droplet', blood_pressure: 'stethoscope', spo2: 'droplet', stress_vendor_score: 'brain', skin_temperature: 'thermometer',
  body_temperature: 'thermometer', respiratory_rate: 'wind', recovery_score: 'battery-medium', sleep_score: 'moon', health_score: 'activity',
};

export const KIND_ICON: Record<Kind, IconName> = {
  heart: 'heart', hrv: 'activity', ecg: 'heart-pulse', sleep: 'moon', activity: 'footprints', body: 'scale', glucose: 'droplet',
  pressure: 'stethoscope', vitals: 'wind', scores: 'sigma',
};

/** ชนิดที่ยังไม่มีหน้าของตัวเองเปิดประวัติของหมวดนั้นแทน */
export const PAGE_OF: Partial<Record<DataType, Href>> = {
  heart_rate: '/heart-rate', resting_heart_rate: '/heart-rate', sleep_session: '/sleep', sleep_score: '/sleep',
  steps: '/activity', distance: '/activity', active_calories: '/activity', total_calories: '/activity', active_minutes: '/activity', workout: '/activity',
  weight: '/body', body_fat: '/body', blood_glucose: '/glucose',
  blood_pressure: '/history?kind=pressure', hrv: '/history?kind=hrv', spo2: '/history?kind=vitals', respiratory_rate: '/history?kind=vitals',
  skin_temperature: '/history?kind=vitals', body_temperature: '/history?kind=vitals',
};

export const FORM_FOR: Partial<Record<DataType, FormName>> = {
  blood_glucose: 'glucose', weight: 'body', body_fat: 'body', blood_pressure: 'pressure', workout: 'workout', sleep_session: 'sleep',
};
