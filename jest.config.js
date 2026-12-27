/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/tests/**/*.test.ts?(x)'],
  setupFiles: ['<rootDir>/tests/support/setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // Jest อ่านไฟล์ .mjs ไม่ได้ จึงใช้ชุดเดียวกันที่เป็น CommonJS
    '^lucide-react-native/icons/(.*)$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
  },
  // แพ็กเกจที่แจกเป็น ES module ต้องแปลงก่อน Jest จึงอ่านได้
  transformIgnorePatterns: [
    '/node_modules/(?!((jest-)?react-native|@react-native|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|@noble/.*|@shopify/react-native-skia|lucide-react-native|standard-navigation))',
  ],
};
