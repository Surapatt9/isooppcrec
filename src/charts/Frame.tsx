// กรอบที่กราฟทุกแบบใช้ร่วมกัน: เส้นอ้างอิง ป้ายแกน และพื้นที่ลากอ่านค่า
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';
import { Canvas, Group, Path } from './draw';
import { gridPath, yOf, type Scale } from './paths';
import { useScrub } from './useScrub';

/** ที่ว่างด้านขวาสำหรับตัวเลขของแกนตั้ง */
const RIGHT = 38;
const PAD = 6;

export interface Tick {
  /** 0–1 ของความกว้าง */
  at: number;
  label: string;
}

interface FrameProps {
  label: string;
  height?: number;
  scale: Scale;
  showY: (value: number) => string;
  ticks: readonly Tick[];
  /** ตำแหน่งแนวนอนของจุดที่เลือกได้ 0–1 */
  stops: readonly number[];
  selected: number | null;
  onSelect: (index: number) => void;
  describe: (index: number) => string;
  children: (width: number, height: number) => ReactNode;
}

export function Frame({ label, height = 180, scale, showY, ticks, stops, selected, onSelect, describe, children }: FrameProps) {
  const c = useColors();
  const [outer, setOuter] = useState(0);
  const width = Math.max(0, outer - RIGHT);
  const { gesture, accessibility } = useScrub({ label, xs: stops.map((s) => s * width), selected, onSelect, describe });
  const x = selected === null || stops[selected] === undefined ? null : stops[selected] * width;
  return (
    <View onLayout={(e) => setOuter(e.nativeEvent.layout.width)} style={{ height: height + PAD + 28 }}>
      <GestureDetector gesture={gesture}>
        <View {...accessibility} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: height + PAD * 2 }}>
          {width > 0 ? (
            <Canvas style={{ width: width + PAD * 2, height: height + PAD * 2, marginLeft: -PAD }} pointerEvents="none">
              <Shift>
                <Path path={gridPath(scale, width, height)} style="stroke" strokeWidth={1} color={c.surface2} />
                {x === null ? null : <Path path={`M${x.toFixed(1)} 0V${height}`} style="stroke" strokeWidth={1} color={c.text2} />}
                {children(width, height)}
              </Shift>
            </Canvas>
          ) : null}
        </View>
      </GestureDetector>
      <View pointerEvents="none" aria-hidden style={{ position: 'absolute', inset: 0 }}>
        {scale.ticks.map((t) => (
          <View key={t} style={{ position: 'absolute', right: 0, top: PAD + yOf(t, scale, height) - 9 }}>
            <Text kind="micro" tone="text3" number>{showY(t)}</Text>
          </View>
        ))}
        {ticks.map((t) => (
          <View
            key={`${t.at}${t.label}`}
            style={{ position: 'absolute', top: height + PAD + 8, width: 80, left: t.at * width - (t.at <= 0.02 ? 0 : t.at >= 0.98 ? 80 : 40) }}
          >
            <Text kind="micro" tone="text3" numberOfLines={1} align={t.at <= 0.02 ? 'left' : t.at >= 0.98 ? 'right' : 'center'}>{t.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** เว้นขอบไว้ให้จุดและเส้นหนาไม่ถูกตัดที่ริมภาพ */
function Shift({ children }: { children: ReactNode }) {
  return <Group transform={[{ translateX: PAD }, { translateY: PAD }]}>{children}</Group>;
}
