// ตรวจว่าใครเรียก และบัญชีที่เปิดเข้าสู่ระบบสองขั้นต้องผ่านขั้นที่สองแล้ว
import { createSupabaseContext, type SupabaseContext } from '@supabase/server';

export interface Caller {
  userId: string;
  /** ข้ามกฎ Row Level Security ได้ ต้องระบุ userId ในทุกคำสั่ง */
  admin: SupabaseContext['supabaseAdmin'];
}

export const refuse = (status: number, code: string): Response => Response.json({ code }, { status });

export async function requireUser(req: Request): Promise<Caller | Response> {
  const { data, error } = await createSupabaseContext(req, { auth: 'user' });
  if (error) return refuse(error.status, 'not_signed_in');
  const userId = data.userClaims?.id;
  if (!userId) return refuse(401, 'not_signed_in');

  // token ยังไม่หมดอายุแต่บัญชีอาจถูกลบหรือเพิ่งเปิดสองขั้น จึงถามสถานะล่าสุดจากเซิร์ฟเวอร์
  const { data: found, error: missing } = await data.supabaseAdmin.auth.admin.getUserById(userId);
  if (missing || !found.user) return refuse(401, 'not_signed_in');
  const needsSecondStep = (found.user.factors ?? []).some((factor) => factor.status === 'verified');
  if (needsSecondStep && data.jwtClaims?.aal !== 'aal2') return refuse(403, 'second_step_required');

  return { userId, admin: data.supabaseAdmin };
}
