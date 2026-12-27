// ลิงก์ที่เปิดแอปตรงหน้าที่ต้องการจากแอปอื่น มีเฉพาะชุดเว็บ ในลิงก์มีแค่ชื่อหน้า ไม่มีค่าสุขภาพ
import { useT } from '@/i18n';
import { useWebApp, webApp } from '@/queries/useWebApp';
import { Button } from '../Button';
import { List, NavRow, Section } from '../Card';
import type { IconName } from '../Icon';
import { Note, showSnack } from '../Notice';
import { Sheet } from '../Sheet';
import { Text } from '../Text';
import { CHOICES } from './QuickEntry';

export function LinksSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const web = useWebApp();
  if (!web) return null;
  const pages: readonly { path: string; icon: IconName; name: string }[] = [
    ...CHOICES.map(([form, icon]) => ({ path: `?add=${form}`, icon, name: t(`entry.new.${form}`) })),
    { path: 'device', icon: 'bluetooth', name: t('setup.title') },
  ];
  // แผ่นปิดก่อน เพราะแถบแจ้งอยู่หลังแผ่น
  const copy = (path?: string) => webApp.copyLink(path).then(() => { onClose(); showSnack(t('appLinks.copied')); }, () => { onClose(); showSnack(t('appLinks.copyFailed')); });
  return (
    <Sheet open={open} title={t('appLinks.title')} onClose={onClose}>
      <Button icon="share" text={t('appLinks.share')} onPress={async () => { if ((await webApp.shareLink()) === 'cannot') await copy(); }} />
      <Text tone="text2">{t('appLinks.why')}</Text>
      <Section title={t('appLinks.list')}>
        <List>{pages.map((p) => <NavRow key={p.path} icon={p.icon} name={p.name} chevron={false} onPress={() => copy(p.path)} />)}</List>
      </Section>
      {web.ios ? <Note text={t('appLinks.ios')} /> : null}
    </Sheet>
  );
}
