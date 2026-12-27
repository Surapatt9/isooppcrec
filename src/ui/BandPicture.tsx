// ภาพวาดสายรัดไม่มีหน้าจอ เป็นภาพประกอบ ไม่ใช่รูปสินค้าจริง
import Svg, { Ellipse, Path } from 'react-native-svg';

import { useColors } from './theme';

export function BandPicture({ width = 216 }: { width?: number }) {
  const c = useColors();
  return (
    <Svg width={width} height={Math.round(width * 0.58)} viewBox="0 0 240 139" aria-hidden>
      <Ellipse cx={120} cy={42} rx={98} ry={30} fill={c.surface} stroke={c.line} strokeWidth={1.5} />
      <Path d="M22 42A98 30 0 0 0 218 42V92A98 34 0 0 1 22 92Z" fill={c.surface2} stroke={c.line} strokeWidth={1.5} strokeLinejoin="round" />
      <Path d="M22 55A98 31 0 0 0 218 55M22 79A98 33 0 0 0 218 79" fill="none" stroke={c.surface3} strokeWidth={1.5} />
      <Path d="M94 71Q120 74 146 71Q156 70 156 80V108Q156 118 146 119Q120 122 94 119Q84 118 84 108V80Q84 70 94 71Z" fill={c.surface3} stroke={c.text3} strokeWidth={1.5} />
      <Path d="M97 80Q120 83 143 80" fill="none" stroke={c.text3} strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}
