// กันโฟลเดอร์ฐานข้อมูลออกจากการสำรอง iCloud และ Finder เพราะแพ็กเกจของ Expo ไม่มีคำสั่งนี้
// ฝั่ง Android ใช้กฎใน plugins/withoutBackup.js ซึ่งกันทั้งแอปตั้งแต่ตอน build
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

interface PrivateStorage {
  excludeFromBackup(uri: string): boolean;
}

const native = requireOptionalNativeModule<PrivateStorage>('PrivateStorage');

/** คืน true เมื่อไฟล์ในโฟลเดอร์นี้จะไม่ถูกนำไปสำรอง */
export function excludeFromBackup(uri: string): boolean {
  return Platform.OS === 'ios' ? (native?.excludeFromBackup(uri) ?? false) : true;
}
