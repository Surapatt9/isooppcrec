// เบราว์เซอร์สร้างไฟล์ PDF เองไม่ได้ จึงเก็บ HTML ไว้แล้วเปิดหน้าพิมพ์ใน share.web.ts ผู้ใช้เลือกบันทึกเป็น PDF
import type { MadeFile } from './names';
import { writeExport } from './share';

export const htmlToPdf = (name: string, html: string): Promise<MadeFile> => writeExport(name, html);
