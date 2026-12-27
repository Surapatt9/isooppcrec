// ชิ้นส่วนวาดกราฟในเบราว์เซอร์ ใช้ SVG ของเบราว์เซอร์เอง จึงไม่ต้องโหลด CanvasKit ขนาด 8 MB ของ Skia
import { useEffect, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { motion } from '@/ui/tokens';

export function Canvas({ style, pointerEvents, children }: { style?: StyleProp<ViewStyle>; pointerEvents?: 'none' | 'auto'; children?: ReactNode }) {
  return (
    <View style={style} pointerEvents={pointerEvents}>
      <svg width="100%" height="100%" aria-hidden focusable={false} style={{ display: 'block' }}>{children}</svg>
    </View>
  );
}

type Move = { translateX: number } | { translateY: number };
export function Group({ transform, children }: { transform?: readonly Move[]; children?: ReactNode }) {
  const [x, y] = (transform ?? []).reduce<[number, number]>(([a, b], m) => ('translateX' in m ? [a + m.translateX, b] : [a, b + m.translateY]), [0, 0]);
  return <g transform={x || y ? `translate(${x} ${y})` : undefined}>{children}</g>;
}

interface PathProps {
  path: string;
  color: string;
  style?: 'fill' | 'stroke';
  strokeWidth?: number;
  strokeCap?: 'butt' | 'round' | 'square';
  strokeJoin?: 'miter' | 'round' | 'bevel';
  opacity?: number;
}
export function Path({ path, color, style = 'fill', strokeWidth = 1, strokeCap = 'butt', strokeJoin = 'miter', opacity }: PathProps) {
  return style === 'fill' ? <path d={path} fill={color} opacity={opacity} />
    : <path d={path} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap={strokeCap} strokeLinejoin={strokeJoin} opacity={opacity} />;
}

interface Box { x: number; y: number; width: number; height: number; color: string }
export const Rect = ({ color, ...box }: Box) => <rect {...box} fill={color} />;
export const RoundedRect = ({ color, r, ...box }: Box & { r: number }) => <rect {...box} rx={r} fill={color} />;
export const Circle = ({ color, ...at }: { cx: number; cy: number; r: number; color: string }) => <circle {...at} fill={color} />;

/** เส้นโค้งที่วิ่งจากต้นทางถึงส่วนที่กำหนด share อยู่ระหว่าง 0 ถึง 1 */
export function Arc({ path, share, strokeWidth, color }: { path: string; share: number; strokeWidth: number; color: string }) {
  const still = useReducedMotion();
  const [drawn, setDrawn] = useState(still ? share : 0);
  useEffect(() => {
    // วาดเฟรมแรกที่ศูนย์ก่อน เบราว์เซอร์จึงมีจุดเริ่มให้เลื่อน
    const frame = requestAnimationFrame(() => setDrawn(share));
    return () => cancelAnimationFrame(frame);
  }, [share]);
  return (
    <path
      d={path} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" pathLength={1} strokeDasharray="1 2"
      // หัวเส้นแบบมนยังเห็นเป็นจุดแม้ยาวศูนย์ จึงซ่อนไว้จนกว่าจะเริ่มวาด
      style={{ strokeDashoffset: 1 - drawn, opacity: drawn > 0 ? 1 : 0, transition: still ? undefined : `stroke-dashoffset ${motion.ring}ms cubic-bezier(0.16, 1, 0.3, 1)` }}
    />
  );
}
