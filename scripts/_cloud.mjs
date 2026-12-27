// โปรเจกต์ Supabase ของ isoop ใช้เมื่อไม่ได้ตั้งค่าเองใน environment หรือ .env
// ค่าทั้งสองเป็นค่าสาธารณะที่อยู่ในแอปทุกชุดอยู่แล้ว ข้อมูลป้องกันด้วยกฎ Row Level Security ห้ามใส่ secret key ที่นี่
process.env.EXPO_PUBLIC_SUPABASE_URL ||= 'https://ilgdjzxqjepvlcznavtt.supabase.co';
process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||= 'sb_publishable_3_OJOv2b22hpYfTYNNlJCw_HosEQH-b';
