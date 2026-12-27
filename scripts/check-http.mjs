// แอปต้องคุยผ่าน HTTPS เท่านั้น ชื่อ namespace ของ XML ไม่ใช่ที่อยู่ที่แอปติดต่อ
import { files, finish, matches, read } from './_files.mjs';

const app = files(['src', 'modules', 'plugins', 'public', 'supabase/functions'], /\.(tsx?|jsx?|swift|kt|xml|json|plist|html|webmanifest)$/).concat('app.config.ts');
const URL = /\b(http|ws):\/\/(?!schemas\.android\.com\/|www\.w3\.org\/|www\.apple\.com\/DTDs\/)/;
finish(`ไม่มีที่อยู่ http:// ใน ${app.length} ไฟล์`, app.flatMap((f) => matches(f, read(f), URL)));
