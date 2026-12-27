// เหตุที่เปิดฐานข้อมูลไม่ได้ แต่ละเหตุมีทางออกต่างกัน หน้าจอจึงต้องแยกได้

/** ชุด build นี้ไม่มี SQLCipher คำสั่งใส่กุญแจจะไม่มีผลและไม่แจ้งเตือน จึงต้องหยุดก่อน */
export class EncryptionMissingError extends Error {
  override name = 'EncryptionMissingError';
}
/** มีไฟล์ข้อมูลแต่ไม่มีกุญแจที่เปิดได้ ข้อมูลเดิมกู้จากเครื่องนี้ไม่ได้ ต้องใช้ไฟล์สำรอง */
export class KeyLostError extends Error {
  override name = 'KeyLostError';
}
/** กุญแจถูกห่อด้วยรหัสของผู้ใช้ ต้องใส่รหัสก่อน (เฉพาะในเบราว์เซอร์) */
export class KeyLockedError extends Error {
  override name = 'KeyLockedError';
}
/** แอปเปิดอยู่ในหน้าต่างอื่น ฐานข้อมูลเปิดได้ทีละหน้าต่าง (เฉพาะในเบราว์เซอร์) */
export class OpenElsewhereError extends Error {
  override name = 'OpenElsewhereError';
}
/** เบราว์เซอร์เก่าไป หรืออยู่ในโหมดส่วนตัว จึงไม่มีที่เก็บข้อมูลที่ใช้ได้ */
export class NoStorageError extends Error {
  override name = 'NoStorageError';
}
