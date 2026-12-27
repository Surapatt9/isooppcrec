// ลิงก์ที่ไม่มีหน้ารองรับ
import { useRouter } from 'expo-router';

import { useT } from '@/i18n';
import { Screen } from '@/ui/Screen';
import { StateView } from '@/ui/StateView';

export default function NotFoundScreen() {
  const t = useT();
  const router = useRouter();
  return <Screen center><StateView icon="circle-help" title={t('notFound.title')} body={t('notFound.why')} actions={[{ text: t('common.home'), onPress: () => router.replace('/') }]} /></Screen>;
}
