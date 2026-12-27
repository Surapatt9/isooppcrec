// อธิบายว่าคะแนนแต่ละตัวคิดอย่างไร เปิดจากวงคะแนนและการ์ดคะแนน
import type { HealthRecord } from '@/engine/record';
import { useT } from '@/i18n';
import { Card } from './Card';
import { Note } from './Notice';
import { Sheet } from './Sheet';
import { Text } from './Text';

export type ScoreName = 'recovery' | 'sleep' | 'health';

export function ScoreSheet({ score, record, nights, needed, onClose }: {
  score: ScoreName | null;
  record: HealthRecord | null;
  /** จำนวนคืนที่มีแล้วและที่ต้องมี */
  nights: number;
  needed: number;
  onClose: () => void;
}) {
  const t = useT();
  if (!score) return null;
  return (
    <Sheet open title={t(`score.${score}.title`)} onClose={onClose}>
      {record?.value == null ? (
        <Card style={{ gap: 4 }}>
          <Text kind="label">{t('score.notYet')}</Text>
          <Text kind="caption" tone="text2">{t(`score.${score}.needs`, { n: nights, needed })}</Text>
        </Card>
      ) : null}
      <Text tone="text2">{t(`score.${score}.how`)}</Text>
      <Note text={t('common.notMedical')} />
    </Sheet>
  );
}
