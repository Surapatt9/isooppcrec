// ข้อความสถานะสายรัดบรรทัดเดียว ใช้บนหน้าหลัก โปรไฟล์ และหน้าอุปกรณ์
// "เชื่อมต่อแล้ว" ขึ้นเฉพาะตอนที่บลูทูธต่อกับเครื่องจริงและอ่านรายการช่องได้ครบแล้วเท่านั้น
import type { Translate } from '@/i18n';
import type { Band, StoredDevice } from '@/queries/useDevice';
import type { IconName } from './Icon';
import type { Tone } from './tokens';

export interface BandStatus {
  title: string;
  sub: string;
  icon: IconName;
  tone: Tone;
}

export function bandStatus(band: Band, paired: readonly StoredDevice[], t: Translate): BandStatus {
  if (band.connected) return { title: t('band.connected'), sub: t('band.inspectOnly'), icon: 'bluetooth', tone: 'good' };
  if (band.connecting) return { title: t('band.connecting'), sub: t('band.wait'), icon: 'bluetooth-searching', tone: 'text' };
  if (band.state === 'Scanning') return { title: t('band.searching'), sub: t('band.near'), icon: 'bluetooth-searching', tone: 'text' };
  if (band.state === 'Lost') return { title: t('band.lost'), sub: t('band.lostSub'), icon: 'unplug', tone: 'mid' };
  if (paired.length) return { title: t('band.notConnected'), sub: paired[0]!.modelName ?? paired[0]!.advertisedName ?? t('band.unnamed'), icon: 'watch', tone: 'text2' };
  return { title: t('band.none'), sub: t('band.noneSub'), icon: 'watch', tone: 'text2' };
}
