// ตัวแทน Keychain และ Keystore เก็บในหน่วยความจำ
export const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 1;
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 2;
export const items = new Map<string, string>();
export const usedOptions: unknown[] = [];

export const getItemAsync = async (name: string) => items.get(name) ?? null;
export const setItemAsync = async (name: string, value: string, options: unknown) => {
  usedOptions.push(options);
  items.set(name, value);
};
export const deleteItemAsync = async (name: string) => void items.delete(name);
