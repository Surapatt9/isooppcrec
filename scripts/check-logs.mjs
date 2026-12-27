// บันทึกการทำงานต้องผ่าน src/privacy/safeLog.ts ซึ่งรับเฉพาะรหัส จำนวน และเวลา
import { files, finish, matches, read, withoutComments } from './_files.mjs';

const app = files(['src', 'modules', 'supabase/functions'], /\.(tsx?|swift|kt)$/);
const PRINTS = /\bconsole\.\w+\(|\bLog\.[vdiwe]\(|\bprintln\(|\bNSLog\(|\bos_log\(|\bdebugPrint\(|(^|[^\w.])print\(|\bLogger\(|\bTimber\./;
/** ฟังก์ชันบนเซิร์ฟเวอร์พิมพ์ได้จุดเดียว เป็นชื่องานกับรหัสข้อผิดพลาด ใช้เมื่อเขียน audit_logs ไม่ได้ */
const ALLOWED = ['supabase/functions/_shared/audit.ts'];
const problems = app.filter((f) => !ALLOWED.includes(f)).flatMap((f) => matches(f, withoutComments(read(f)), PRINTS).map((at) => `${at} พิมพ์ลง log โดยตรง`));
for (const file of app.filter((f) => f.startsWith('src/'))) {
  const code = withoutComments(read(file));
  if (/\baddDiagnostic\b/.test(code) && !['src/privacy/safeLog.ts', 'src/db/diagnosticLogs.ts'].includes(file)) problems.push(`${file} เขียน diagnostic_logs โดยไม่ผ่าน safeLog`);
}
finish(`ไม่มีการเขียน log นอก safeLog ใน ${app.length} ไฟล์`, problems);
