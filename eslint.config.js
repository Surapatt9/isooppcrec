// กฎว่าใครเรียกใครได้ (docs/FILE_STRUCTURE.md หัวข้อ 3) ผิดกฎแล้วรวมโค้ดไม่ได้
const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

/** ชื่อโฟลเดอร์ชั้นที่ห้ามเรียก ครอบคลุมทั้งแบบ @/db/open และ ../db/open */
const layers = (names, message) => ({ regex: `^(@/|(\\.\\./)+)(${names})(/|$)`, message });
const packages = (names, message) => ({ regex: `^(${names})(/|$)`, message });
const restrict = (files, patterns, ignores = []) => ({
  files, ignores,
  rules: { 'no-restricted-imports': ['error', { patterns }] },
});

const STORAGE = packages('expo-sqlite|expo-secure-store|expo-file-system', 'หน้าจอไม่แตะที่เก็บข้อมูลเอง ให้ผ่าน src/queries/');
const NETWORK = packages('@supabase/supabase-js|expo-sharing|expo-web-browser', 'ข้อมูลออกจากแอปได้เฉพาะไฟล์ใน src/cloud/ และ src/reports/share.ts');
const NATIVE = { regex: 'modules/majdomo-loop-ble', message: 'บลูทูธใช้ได้เฉพาะใน src/devices/' };
/** ทางเข้าของระเบียนสุขภาพมีทางเดียว */
const WRITE = {
  regex: '(^|/)(db/)?healthRecords$', importNames: ['saveRecord', 'saveFromCloud'],
  message: 'ระเบียนสุขภาพเข้าได้ทาง src/engine/ingest.ts เท่านั้น',
};
const MOCK = { regex: 'mockAdapter$', message: 'ค่าจำลองใช้ได้เฉพาะในการทดสอบและจุดเดียวที่ปิดไว้ในชุดเผยแพร่' };

const everywhere = [NETWORK, NATIVE, WRITE, MOCK];

module.exports = defineConfig([
  { ignores: ['node_modules', 'ios', 'android', 'dist', '.vercel', '.expo', 'supabase/functions', 'expo-env.d.ts', '.expo-shared'] },
  expo,
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-console': 'error',
      'no-restricted-globals': ['error', { name: 'fetch', message: 'ติดต่อเครือข่ายได้เฉพาะใน src/cloud/' }, 'XMLHttpRequest', 'WebSocket', 'EventSource',
        ...['localStorage', 'sessionStorage'].map((name) => ({ name, message: 'อ่านได้โดยไม่เข้ารหัส ให้เก็บผ่าน src/db/' }))],
      'no-restricted-syntax': ['error', { selector: "MemberExpression[object.name='globalThis'][property.name='fetch']", message: 'ติดต่อเครือข่ายได้เฉพาะใน src/cloud/' }],
    },
  },
  // ใช้กับทุกชั้น แล้วชั้นที่มีข้อห้ามมากกว่านี้ตั้งทับด้านล่าง
  restrict(['src/**/*.{ts,tsx}'], everywhere, ['src/cloud/**', 'src/devices/**', 'src/engine/ingest.ts', 'src/reports/share.ts', 'src/db/**']),
  restrict(['src/cloud/**'], [NATIVE, WRITE, MOCK]),
  restrict(['src/devices/**'], [NETWORK, WRITE, MOCK], ['src/devices/adapters/**']),
  restrict(['src/db/**'], [NETWORK, NATIVE, MOCK, layers('app|ui|charts|queries|cloud|devices|reports', 'ฐานข้อมูลอยู่ชั้นล่างสุด ไม่เรียกชั้นบน')]),
  // ข้อ 1: หน้าจอไม่แตะฐานข้อมูล บลูทูธ หรือเครือข่ายเอง
  restrict(
    ['src/app/**', 'src/ui/**', 'src/charts/**'],
    [...everywhere, STORAGE, layers('db|devices|cloud|platforms|reports|engine/ingest|privacy/(?!privacyCover$)', 'หน้าจอเรียกได้เฉพาะ src/queries/')],
  ),
  // ข้อ 5: สูตรรับค่าเข้าแล้วคืนผล ไม่อ่านอะไรเอง
  restrict(['src/analytics/**'], [...everywhere, STORAGE, layers('app|ui|charts|queries|db|devices|cloud|privacy|reports', 'สูตรต้องไม่อ่านข้อมูลเอง')]),
  { files: ['scripts/**', '*.config.js', 'plugins/**', 'tests/support/*.js'], languageOptions: { globals: { require: 'readonly', module: 'writable', __dirname: 'readonly', process: 'readonly', console: 'readonly' } } },
  { files: ['tests/web/**'], languageOptions: { globals: { process: 'readonly', Buffer: 'readonly', window: 'readonly', document: 'readonly' } } },
  { files: ['scripts/service-worker.js'], languageOptions: { globals: { self: 'readonly', caches: 'readonly', __FILES__: 'readonly' } } },
  { files: ['tests/**'], rules: { '@typescript-eslint/no-require-imports': 'off', 'import/first': 'off' } },
]);
