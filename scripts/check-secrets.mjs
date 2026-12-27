// หากุญแจลับและรหัสผ่านที่หลุดเข้ามาในโค้ด รายงานเฉพาะตำแหน่ง ไม่พิมพ์ค่าที่พบ
import { files, finish, matches, read } from './_files.mjs';

const SECRETS = {
  'กุญแจส่วนตัว': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  'กุญแจลับ Supabase': /\bsb_secret_[\w-]{10,}/,
  'กุญแจ service_role หรือโทเคน JWT': /\beyJ[\w-]{15,}\.eyJ[\w-]{15,}\.[\w-]{10,}/,
  'กุญแจ API แบบ sk-': /\bsk-[\w-]{20,}/,
  'กุญแจ AWS': /\b(AKIA|ASIA)[0-9A-Z]{16}\b/,
  'กุญแจ Google': /\bAIza[\w-]{35}\b/,
  'โทเคน GitHub': /\b(gh[pousr]_\w{30,}|github_pat_\w{30,})/,
  'โทเคน Slack': /\bxox[abprs]-[\w-]{10,}/,
  'ความลับที่เขียนตรง ๆ': /\b(client_?secret|api_?key|access_?token|service_?role_?key)\b['"]?\s*[:=]\s*['"][\w./+-]{16,}['"]/i,
};
/** ไฟล์ตั้งค่าจริงและกุญแจเซ็นแอปต้องไม่อยู่ในโปรเจกต์ที่จะส่งต่อ (.gitignore กันไว้แล้ว ตรงนี้ตรวจซ้ำ) */
const FILES = /(^|\/)(\.env(\.(?!example)[\w.]+)?|[^/]+\.(jks|keystore|p8|p12|mobileprovision))$/;

const all = files(['.'], /./);
const text = all.filter((f) => !/\.(png|ttf|jar|aar|zip|isoop)$|(^|\/)package-lock\.json$/.test(f));
finish(`ไม่พบกุญแจลับใน ${text.length} ไฟล์`, [
  ...text.flatMap((f) => Object.entries(SECRETS).flatMap(([name, pattern]) => matches(f, read(f), pattern).map((at) => `${at} ${name}`))),
  ...all.filter((f) => FILES.test(f)).map((f) => `${f} ไฟล์นี้เก็บไว้ในเครื่องของคุณเท่านั้น`),
]);
