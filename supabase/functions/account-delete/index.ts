// ลบบัญชีและทุกแถวของผู้ใช้ ลบแถวใน auth.users แล้วตารางอื่นหายตาม foreign key แบบ cascade
// Phase 4 ต้องยกเลิก token ของ Strava ก่อนลบ ตอนนี้ยังไม่มีใครเชื่อม Strava ได้
import { audit } from '../_shared/audit.ts';
import { refuse, requireUser } from '../_shared/requireUser.ts';

const NAME = 'account-delete';

export default {
  fetch: async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return refuse(405, 'method_not_allowed');
    const caller = await requireUser(req);
    if (caller instanceof Response) return caller;

    const { error } = await caller.admin.auth.admin.deleteUser(caller.userId);
    await audit(caller, NAME, error ? 'account_delete_failed' : 'account_deleted', error?.code);
    return error ? refuse(500, 'delete_failed') : Response.json({ deleted: true });
  },
};
