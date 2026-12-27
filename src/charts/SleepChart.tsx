// ระยะการนอนตามเวลา วาดเฉพาะช่วงที่อุปกรณ์วัดมา ช่วงที่ขาดเว้นว่าง
import { useState } from 'react';
import { View } from 'react-native';

import type { SleepStage } from '@/engine/record';
import { useFormat, useT } from '@/i18n';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';
import type { Tone } from '@/ui/tokens';
import { Canvas, Path, RoundedRect } from './draw';

export interface StageBlock {
  stage: SleepStage;
  startedAt: string;
  endedAt: string;
}

export const STAGE_ROWS = ['awake', 'rem', 'light', 'deep'] as const satisfies readonly SleepStage[];
export const STAGE_TONE: Record<(typeof STAGE_ROWS)[number], Tone> = { awake: 'text3', rem: 'sleepRem', light: 'sleepLight', deep: 'sleepDeep' };
const ROW = 32;
const NAMES = 64;

export function SleepChart({ stages, timezone }: { stages: readonly StageBlock[]; timezone: string }) {
  const c = useColors();
  const t = useT();
  const format = useFormat();
  const [width, setWidth] = useState(0);
  if (!stages.length) return null;
  const start = Math.min(...stages.map((s) => Date.parse(s.startedAt)));
  const end = Math.max(...stages.map((s) => Date.parse(s.endedAt)));
  const plot = Math.max(0, width - NAMES);
  const x = (utc: string) => ((Date.parse(utc) - start) / (end - start)) * plot;
  const minutes = (stage: SleepStage) =>
    stages.filter((s) => s.stage === stage).reduce((sum, s) => sum + (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 60_000, 0);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${t('sleep.stages')} ${STAGE_ROWS.map((s) => `${t(`stage.${s}`)} ${format.duration(minutes(s))}`).join(' ')}`}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ gap: 8 }}
    >
      <View style={{ height: ROW * STAGE_ROWS.length }}>
        {STAGE_ROWS.map((stage, i) => (
          <View key={stage} style={{ position: 'absolute', left: 0, top: i * ROW + 7 }}><Text kind="micro" tone="text2">{t(`stage.${stage}`)}</Text></View>
        ))}
        {plot > 0 ? (
          <Canvas style={{ position: 'absolute', left: NAMES, top: 0, width: plot, height: ROW * STAGE_ROWS.length }}>
            {STAGE_ROWS.map((stage, i) => <Path key={stage} path={`M0 ${i * ROW + ROW / 2}H${plot}`} style="stroke" strokeWidth={1} color={c.surface2} />)}
            {stages.map((s) => {
              const row = STAGE_ROWS.indexOf(s.stage as (typeof STAGE_ROWS)[number]);
              if (row < 0) return null;
              return <RoundedRect key={s.startedAt} x={x(s.startedAt)} y={row * ROW + 6} width={Math.max(1.5, x(s.endedAt) - x(s.startedAt) - 1)} height={ROW - 12} r={3} color={c[STAGE_TONE[STAGE_ROWS[row]!]]} />;
            })}
          </Canvas>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingLeft: NAMES }}>
        <Text kind="micro" tone="text3" number>{format.time(new Date(start).toISOString(), timezone)}</Text>
        <Text kind="micro" tone="text3" number>{format.time(new Date(end).toISOString(), timezone)}</Text>
      </View>
    </View>
  );
}
