// ตัวแปลงโค้ดของ Expo เปลี่ยน import.meta เป็นตัวแปรนี้ แต่สร้างให้เฉพาะในหน้าหลัก ใน worker ต้องสร้างเอง
// ต้องนำเข้าก่อน wa-sqlite เสมอ
const scope = globalThis as unknown as { __ExpoImportMetaRegistry?: { url: string }; location: { href: string } };
scope.__ExpoImportMetaRegistry ??= { url: scope.location.href };

export {};
