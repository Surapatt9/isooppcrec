// แปลง HTML เป็นไฟล์ PDF ในมือถือ ไม่ดึงอะไรจากอินเทอร์เน็ต
import { File } from 'expo-file-system';
import * as Print from 'expo-print';

import { newExport, type MadeFile } from './share';

export async function htmlToPdf(name: string, html: string): Promise<MadeFile> {
  const printed = await Print.printToFileAsync({ html, width: 595, height: 842 });
  const file = newExport(name);
  new File(printed.uri).moveSync(file);
  return { name, uri: file.uri };
}
