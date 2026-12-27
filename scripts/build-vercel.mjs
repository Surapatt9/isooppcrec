// คำสั่งสร้างบน Vercel (vercel.json เรียกไฟล์นี้) ถ้าไม่ได้ตั้งค่าใน Vercel จะต่อกับโปรเจกต์ Supabase ของ isoop
import './_cloud.mjs';

await import('./build-web.mjs');
