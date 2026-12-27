// สิ่งที่ต้องคุยกับระบบของมือถือ ฝั่งเบราว์เซอร์อยู่ใน system.web.ts และมีชื่อเดียวกันครบ
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as SystemUI from 'expo-system-ui';
import { AccessibilityInfo, Appearance, BackHandler, Linking, type HostInstance } from 'react-native';

const AWAKE = 'live-heart-rate';

/** แป้นพิมพ์และหน้าต่างของระบบต้องใช้ธีมเดียวกับแอป */
export function applyTheme(theme: 'system' | 'light' | 'dark', background: string): void {
  Appearance.setColorScheme(theme === 'system' ? 'unspecified' : theme);
  void SystemUI.setBackgroundColorAsync(background);
}

/** ปุ่มย้อนกลับของ Android คืนฟังก์ชันสำหรับเลิกฟัง */
export function onSystemBack(back: () => void): () => void {
  const listening = BackHandler.addEventListener('hardwareBackPress', () => {
    back();
    return true;
  });
  return () => listening.remove();
}

/** ให้โปรแกรมอ่านหน้าจอเริ่มอ่านจากตรงนี้ */
export function focusOn(target: HostInstance | null): void {
  if (target) AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
}

/** ในมือถือใช้ importantForAccessibility และ accessibilityElementsHidden อยู่แล้ว */
export const setInert = (_target: HostInstance | null, _on: boolean): void => {};

/** ใส่ให้ Pressable เพื่อเปิดเว็บหรือแอปอื่น */
export const linkProps = (url: string): object => ({ onPress: () => void Linking.openURL(url) });

/** กันจอดับระหว่างวัดสด คืนฟังก์ชันสำหรับเลิก */
export function keepAwake(): () => void {
  void activateKeepAwakeAsync(AWAKE).catch(() => undefined);
  return () => void deactivateKeepAwake(AWAKE).catch(() => undefined);
}

/** หน้าปกตอนเปิดในเบราว์เซอร์อยู่ในไฟล์ HTML */
export const hideCover = (): void => {};
