// /history เปิดได้จากสามแท็บ เมื่อเปิดลิงก์ตรงหรือโหลดใหม่ต้องได้แท็บประวัติ
// จึงใส่ชื่อแท็บในวงเล็บให้ก่อนตัวนำทางอ่านที่อยู่ ชื่อนี้หายไปเองหลังเปิด
const base = process.env.EXPO_BASE_URL ?? '';
const { pathname, search } = window.location;
if (pathname === `${base}/history`) window.history.replaceState(null, '', `${base}/(history)/history${search}`);

export {};
