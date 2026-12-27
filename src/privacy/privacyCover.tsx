// บังทุกอย่างบนจอเมื่อล็อกอยู่หรือสลับออกจากแอป วางไว้บนสุดของแอปเสมอ รวมถึงเหนือแผ่นเลื่อน
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { AppState, View } from 'react-native';

import { useT } from '@/i18n';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PasscodeGate } from '@/ui/PasscodeGate';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';
import { layout } from '@/ui/tokens';
import { lockSnapshot, METHOD, onLockChange, unlock, unlockWith } from './appLock';

const useLock = () => useSyncExternalStore(onLockChange, lockSnapshot, lockSnapshot);

/** มีอะไรบังอยู่ เนื้อหาข้างหลังต้องกดไม่ได้และไม่ถูกอ่านให้ฟัง */
export function useCovered(): boolean {
  const { locked, covered } = useLock();
  return locked || covered;
}

export function PrivacyCover() {
  const { locked, covered } = useLock();
  const c = useColors();
  if (!locked && !covered) return null;
  return (
    <View accessibilityViewIsModal aria-modal style={{ position: 'absolute', inset: 0, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: layout.edge }}>
      <View style={{ width: '100%', maxWidth: layout.widest - 2 * layout.edge, alignItems: 'center' }}>
      {locked && !covered ? METHOD === 'passcode' ? <PasscodeGate onTry={unlockWith} /> : <LockScreen /> : <Icon name="lock" size={36} tone="text3" />}
      </View>
    </View>
  );
}

function LockScreen() {
  const t = useT();
  const open = () => unlock(t('lock.unlock'), t('common.cancel'));
  const ask = useEffectEvent(() => {
    if (AppState.currentState === 'active') void open().catch(() => undefined);
  });
  // ถามให้เองครั้งเดียวเมื่อหน้าล็อกขึ้น ถ้าผู้ใช้ยกเลิก ปุ่มยังอยู่ให้กดเอง
  useEffect(() => ask(), []);
  return (
    <View style={{ alignSelf: 'stretch', gap: 28 }}>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Icon name="lock" size={44} stroke={1.5} />
        <Text kind="heading" heading align="center">{t('lock.title')}</Text>
        <Text tone="text2" align="center">{t('lock.body')}</Text>
      </View>
      <Button text={t('lock.unlock')} onPress={open} />
    </View>
  );
}
