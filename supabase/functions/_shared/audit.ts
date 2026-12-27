// บันทึกว่าใครทำอะไรเมื่อใด ห้ามใส่ค่าสุขภาพ อีเมล หรือข้อความจากผู้ใช้
import type { Caller } from './requireUser.ts';

type Action = 'account_deleted' | 'account_delete_failed';

/** บันทึกไม่สำเร็จต้องไม่ทำให้งานของผู้ใช้ล้ม จึงเหลือแค่รหัสข้อผิดพลาดใน log ของฟังก์ชัน */
export async function audit({ admin, userId }: Caller, actor: string, action: Action, code?: string): Promise<void> {
  const { error } = await admin.rpc('write_audit', { actor, action, subject: userId, detail: code ? { code } : {} });
  if (error) console.error(JSON.stringify({ actor, action, audit: error.code }));
}
