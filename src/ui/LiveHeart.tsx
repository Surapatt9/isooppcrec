// ชีพจรสดจากสายรัดที่เชื่อมต่ออยู่ ใช้ทั้งหน้าอุปกรณ์และหน้าชีพจร ตัวเลขขึ้นเฉพาะค่าที่เพิ่งได้รับจริง
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { TrendChart } from '@/charts/TrendChart';
import { useFormat, useT } from '@/i18n';
import { band as commands, SHOWN_MS, useBand } from '@/queries/useDevice';
import { Button } from './Button';
import { Card } from './Card';
import { Icon } from './Icon';
import { Banner, Note } from './Notice';
import { keepAwake } from './system';
import { Text } from './Text';

/** หายไปเกินนี้ไม่ลากเส้นต่อ */
const GAP_MS = 5000;
const MINUTE = 60_000;

export function LiveHeart() {
  const t = useT();
  const { connected, heart } = useBand();
  const measuring = connected && (heart.status === 'starting' || heart.status === 'on');
  useEffect(() => (measuring ? keepAwake() : undefined), [measuring]);
  if (!connected || heart.status === 'none') return null;
  if (heart.status === 'unavailable') return <Banner icon="heart" tone="text2" title={t('liveHeart.none')} body={t('liveHeart.noneWhy')} />;
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="heart-pulse" size={20} tone="heart" />
        <Text kind="label" heading style={{ flex: 1 }}>{t('liveHeart.title')}</Text>
      </View>
      {measuring ? <Now /> : (
        <>
          <Text kind="support" tone="text2">{heart.status === 'failed' ? `${t('liveHeart.failed')} ${t('liveHeart.failedHow')}` : t('liveHeart.ready')}</Text>
          <Button icon="heart-pulse" text={t('liveHeart.start')} onPress={commands.startHeart} />
        </>
      )}
    </Card>
  );
}

function Now() {
  const t = useT();
  const format = useFormat();
  const { bpm, waiting, points, saved } = useBand().heart;
  const [selected, setSelected] = useState<number | null>(null);
  const unit = t('unit.bpm');
  const to = points.at(-1)?.at ?? 0;
  // เริ่มที่หนึ่งนาทีแล้วค่อยกว้างขึ้น เส้นจึงเต็มกราฟตั้งแต่แรก
  const minutes = Math.min(SHOWN_MS / MINUTE, Math.max(1, Math.ceil((to - (points[0]?.at ?? to)) / MINUTE)));
  const from = to - minutes * MINUTE;
  const chosen = points.findIndex((p) => p.at === selected);
  return (
    <>
      <View accessible style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text kind="display">{bpm === null ? '–' : format.number(bpm)}</Text>
          <Text tone="text2">{unit}</Text>
        </View>
        <Text kind="caption" tone="text2">{t(waiting ? `liveHeart.${waiting}` : 'liveHeart.now')}</Text>
      </View>
      {points.length > 1 ? (
        <TrendChart
          label={t('liveHeart.title')} tone="heart" height={120} points={points} from={from} to={to} breakAfter={GAP_MS}
          ticks={[{ at: from, label: t('liveHeart.minutesAgo', { n: minutes }) }, { at: to, label: t('liveHeart.nowTick') }]}
          showY={(v) => format.number(v)} describe={(i) => `${format.number(points[i]!.value)} ${unit} ${format.time(points[i]!.at)}`}
          selected={chosen < 0 ? null : chosen} onSelect={(i) => setSelected(points[i]!.at)}
        />
      ) : null}
      <Button kind="secondary" icon="square" text={t('liveHeart.stop')} onPress={commands.stopHeart} />
      <Note text={saved === null ? t('liveHeart.notSaved') : t('liveHeart.saved', { n: saved })} icon="database" />
      <Note text={t('liveHeart.keepOpen')} />
    </>
  );
}
