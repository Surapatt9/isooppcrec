// เรื่องของชุดเว็บที่ต้องให้ผู้ใช้กดเอง: ไฟล์ที่รอบันทึก และรุ่นใหม่ที่ดาวน์โหลดเสร็จแล้ว
import { useEffect } from 'react';

import { useT } from '@/i18n';
import { useWebApp, webApp } from '@/queries/useWebApp';
import { showSnack } from './Notice';

export function WebNotices() {
  const t = useT();
  const { file, update } = useWebApp() ?? { file: null, update: false };
  useEffect(() => {
    if (update) showSnack(t('update.ready'), { text: t('update.use'), run: webApp.update }, { onClose: () => {} });
  }, [update, t]);
  useEffect(() => {
    if (file) showSnack(t('file.ready'), { text: t('file.save'), run: webApp.saveFile }, { onClose: webApp.dropFile });
  }, [file, t]);
  return null;
}
