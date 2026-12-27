// ชิ้นส่วนวาดกราฟในมือถือ ใช้ Skia ฝั่งเบราว์เซอร์อยู่ใน draw.web.tsx และใช้ชื่อกับค่าชุดเดียวกัน
import { Path } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { Easing, useSharedValue, withTiming } from 'react-native-reanimated';

import { motion } from '@/ui/tokens';

export { Canvas, Circle, Group, Path, Rect, RoundedRect } from '@shopify/react-native-skia';

/** เส้นโค้งที่วิ่งจากต้นทางถึงส่วนที่กำหนด share อยู่ระหว่าง 0 ถึง 1 */
export function Arc({ path, share, strokeWidth, color }: { path: string; share: number; strokeWidth: number; color: string }) {
  const drawn = useSharedValue(0);
  useEffect(() => {
    drawn.set(withTiming(share, { duration: motion.ring, easing: Easing.bezier(0.16, 1, 0.3, 1) }));
  }, [drawn, share]);
  return <Path path={path} style="stroke" strokeWidth={strokeWidth} strokeCap="round" color={color} start={0} end={drawn} />;
}
