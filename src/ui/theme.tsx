// ธีมดำเป็นค่าเริ่มต้น เปลี่ยนเป็นสว่างหรือตามมือถือได้ในการตั้งค่า
import { createContext, use } from 'react';
import { useColorScheme } from 'react-native';

import { useDisplay } from '@/i18n';
import { colors, type Colors } from './tokens';

export function useIsDark(): boolean {
  const { theme } = useDisplay();
  const phone = useColorScheme();
  return theme === 'system' ? phone !== 'light' : theme === 'dark';
}

/** พื้นของแผ่นเลื่อนสว่างกว่าหน้าจอหนึ่งขั้น ปุ่มเลือกและรายการบนแผ่นจึงต้องสว่างขึ้นอีกขั้นให้เห็นขอบ */
export const OnSheet = createContext(false);
export const useOnSheet = (): boolean => use(OnSheet);

export const useColors = (): Colors => colors[useIsDark() ? 'dark' : 'light'];
