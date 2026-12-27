// ความลับขนาดเล็กใน Keychain (iPhone) หรือ Keystore (Android) ของเครื่องนี้เท่านั้น ไม่ย้ายตามการสำรองไปเครื่องอื่น
import * as SecureStore from 'expo-secure-store';

const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const readSecret = (name: string): Promise<string | null> => SecureStore.getItemAsync(name, OPTIONS);
export const saveSecret = (name: string, value: string): Promise<void> => SecureStore.setItemAsync(name, value, OPTIONS);
export const deleteSecret = (name: string): Promise<void> => SecureStore.deleteItemAsync(name, OPTIONS);
