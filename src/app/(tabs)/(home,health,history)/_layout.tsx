// หน้าข้อมูลสุขภาพใช้ร่วมกันสามแท็บ เปิดจากแท็บใดก็ย้อนกลับในแท็บนั้น
// หน้าแรกของแท็บหน้าหลักและสุขภาพอยู่ในโฟลเดอร์ของตัวเอง ถ้าใช้ร่วมกันด้วย ที่อยู่ / จะเปิดผิดแท็บ
import { Stack } from 'expo-router';

import { useColors } from '@/ui/theme';

export const unstable_settings = {
  anchor: 'index',
  health: { anchor: 'health' },
  history: { anchor: 'history' },
};

export default function HealthPagesLayout() {
  const c = useColors();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />;
}
