// เหตุที่บันทึกไม่ได้ ถ้าเพราะยังไม่ได้อนุญาต พาไปหน้าอนุญาตได้ทันที
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useT } from '@/i18n';
import type { SaveProblem } from '@/queries/useManualEntry';
import { TextButton } from '../Button';
import { FieldError } from '../Field';

export function FormProblem({ problem, onLeave }: { problem: SaveProblem; onLeave: () => void }) {
  const t = useT();
  const router = useRouter();
  if (!problem) return null;
  return (
    <View style={{ gap: 4 }}>
      <FieldError text={problem === 'failed' ? t('state.saveFailed') : t(`reject.${problem}`)} />
      {problem === 'consent' ? (
        <TextButton
          text={t('form.openConsent')}
          onPress={() => {
            onLeave();
            router.push('/consent/process_health_data');
          }}
        />
      ) : null}
    </View>
  );
}
