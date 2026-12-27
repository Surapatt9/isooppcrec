// เอาสิทธิ์ Sign in with Apple ออก เพราะบัญชี Apple แบบฟรีเซ็นแอปที่ขอสิทธิ์นี้ไม่ได้
// Expo ใส่ให้เองเมื่อมีแพ็กเกจ expo-apple-authentication จึงต้องลบทีหลัง app.config.ts เรียกไฟล์นี้เมื่อยังไม่เปิดปุ่ม Apple
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = (config) =>
  withEntitlementsPlist(config, (mod) => {
    delete mod.modResults['com.apple.developer.applesignin'];
    return mod;
  });
