import type { ExpoConfig } from 'expo/config';

// ค่าที่เปลี่ยนต่อคน เช่น รหัสแอปบน App Store ตั้งใน .env ได้ ค่าตั้งต้นใช้ build ในเครื่องได้ทันที
const appId = process.env.ISOOP_APP_ID ?? 'com.isoop.app';

// บัญชี Apple แบบฟรีเซ็นแอปที่ขอสิทธิ์นี้ไม่ได้ จึงขอเฉพาะเมื่อเปิดปุ่ม Apple แล้ว
const withApple = /\bapple\b/.test(process.env.EXPO_PUBLIC_SIGN_IN_PROVIDERS ?? '');

const config: ExpoConfig = {
  name: 'isoop',
  slug: 'isoop',
  version: '0.4.0',
  scheme: 'isoop',
  orientation: 'portrait',
  platforms: ['ios', 'android', 'web'],
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: appId,
    supportsTablet: false,
    usesAppleSignIn: withApple,
    infoPlist: {
      CFBundleDevelopmentRegion: 'th',
      NSBluetoothAlwaysUsageDescription:
        'ใช้ค้นหาสายรัด MAJDOMO LOOP ของคุณ และอ่านชีพจรสดเมื่อคุณกดวัด ไม่ใช้บลูทูธเพื่อดูตำแหน่ง',
    },
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
    },
  },
  android: {
    package: appId,
    // ข้อมูลสุขภาพไม่เข้า Google Backup และไม่ย้ายเครื่องเอง (SECURITY_POLICY หัวข้อ 5)
    allowBackup: false,
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      backgroundColor: '#000000',
      foregroundImage: './assets/android-icon-foreground.png',
      monochromeImage: './assets/android-icon-foreground.png',
    },
    // สิทธิ์บลูทูธอยู่ใน modules/majdomo-loop-ble เพราะต้องแยกตามรุ่นของ Android
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.RECORD_AUDIO',
    ],
  },
  // หน้าเว็บที่ติดตั้งได้ (PWA) สร้างด้วย npm run build:web แม่แบบอยู่ใน public/
  web: { bundler: 'metro', output: 'single' },
  plugins: [
    'expo-router',
    ['expo-sqlite', { useSQLCipher: true }],
    // กฎการสำรองข้อมูลของเราเข้มกว่าของ expo-secure-store จึงใช้ไฟล์ใน plugins/ แทน
    ['expo-secure-store', { configureAndroidBackup: false, faceIDPermission: 'ใช้ปลดล็อก isoop' }],
    './plugins/withoutBackup',
    ['expo-local-authentication', { faceIDPermission: 'ใช้ปลดล็อก isoop' }],
    [
      'expo-splash-screen',
      { image: './assets/splash-icon.png', imageWidth: 120, backgroundColor: '#FFFFFF', dark: { image: './assets/splash-icon-dark.png', backgroundColor: '#000000' } },
    ],
    [
      'expo-build-properties',
      { android: { minSdkVersion: 26, usesCleartextTraffic: false }, ios: { deploymentTarget: '16.4' } },
    ],
    'expo-font',
    'expo-web-browser',
    withApple ? 'expo-apple-authentication' : './plugins/withoutAppleSignIn',
  ],
  // วางเว็บไว้ใต้โฟลเดอร์ย่อยได้ เช่น GitHub Pages ใช้ /isoop
  experiments: { typedRoutes: true, baseUrl: process.env.ISOOP_BASE_URL || undefined },
};

export default config;
