// เปิดฐานข้อมูลไม่ได้ บอกเหตุตรง ๆ และไม่ลบอะไรจนกว่าผู้ใช้จะสั่ง
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { continueHere, openApp, startOver, unlockApp, type Phase } from '@/queries/useStartup';
import type { ButtonProps } from './Button';
import { PasscodeGate } from './PasscodeGate';
import { StateView } from './StateView';
import { layout } from './tokens';

export function StartupProblem({ phase }: { phase: Phase }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [sure, setSure] = useState(false);
  const retry: ButtonProps = { text: t('common.retry'), kind: 'secondary', onPress: openApp };
  const look = {
    keyLost: {
      title: t('startup.keyLost'),
      body: t(sure ? 'startup.keyLostSure' : 'startup.keyLostWhy'),
      actions: sure
        ? [{ text: t('startup.eraseOld'), kind: 'danger' as const, onPress: startOver }, { text: t('common.cancel'), kind: 'ghost' as const, onPress: () => setSure(false) }]
        : [retry, { text: t('startup.startOver'), kind: 'ghost' as const, onPress: () => setSure(true) }],
    },
    notEncrypted: { title: t('startup.notEncrypted'), body: t('startup.notEncryptedWhy'), actions: [] },
    elsewhere: { icon: 'square' as const, title: t('startup.elsewhere'), body: t('startup.elsewhereWhy'), actions: [{ text: t('startup.here'), onPress: continueHere }] },
    noStorage: { title: t('startup.noStorage'), body: t('startup.noStorageWhy'), actions: [retry] },
    failed: { title: t('state.readFailed'), body: t('startup.failedWhy'), actions: [retry] },
  }[phase as Exclude<Phase, 'opening' | 'ready' | 'locked'>];
  if (!look && phase !== 'locked') return null;
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: layout.edge, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      {look ? <StateView icon="triangle-alert" {...look} /> : <PasscodeGate onTry={unlockApp} />}
    </ScrollView>
  );
}
