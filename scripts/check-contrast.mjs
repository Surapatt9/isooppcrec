// ความคมชัดของทุกคู่สีที่ใช้จริง ตาม WCAG 2: ตัวอักษร 4.5 เส้นและแท่งกราฟ 3.0
import { finish, read } from './_files.mjs';

const { color } = JSON.parse(read('design/tokens.json'));
const channel = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const light = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

const PAIRS = [
  [['text', 'text2', 'text3'], ['bg', 'surface', 'surface2', 'surface3'], 4.5],
  [['good', 'mid', 'low', 'activity'], ['bg', 'surface', 'surface2'], 4.5],
  // ไอคอนในแถบเตือนบนแผ่นเลื่อน ไม่ใช้กับตัวอักษร
  [['low', 'mid'], ['surface3'], 3],
  [['sleep', 'sleepDeep', 'sleepRem', 'sleepLight'], ['bg', 'surface'], 3],
  [['onAction'], ['action'], 4.5],
];
let checked = 0;
const problems = [];
for (const [theme, c] of Object.entries(color)) {
  for (const [fronts, backs, need] of PAIRS) for (const front of fronts) for (const back of backs) {
    checked += 1;
    const value = contrast(c[front], c[back]);
    if (!(value >= need)) problems.push(`${theme}: ${front} บน ${back} ได้ ${value.toFixed(2)} ต้องได้ ${need}`);
  }
}
finish(`คู่สี ${checked} คู่ผ่านเกณฑ์`, problems);
