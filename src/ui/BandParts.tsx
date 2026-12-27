// ชิ้นส่วนของหน้าอุปกรณ์: ขั้นตอนการเชื่อม ปัญหาพร้อมทางแก้ รายการเครื่องที่พบ และสถานะข้อมูลแต่ละชนิด
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useFormat, useT } from '@/i18n';
import { band as commands, canOpenSettings, signalStrength, type Band, type Capability, type FoundDevice, type ProblemCode } from '@/queries/useDevice';
import { BandPicture } from './BandPicture';
import type { ButtonProps } from './Button';
import { Card, InfoRow, List, NavRow } from './Card';
import { CapabilityTag } from './CapabilityTag';
import { Icon, type IconName } from './Icon';
import { StateView } from './StateView';
import { Text } from './Text';
import { useColors } from './theme';

/** วงหมุนระหว่างค้นหา หยุดนิ่งเมื่อผู้ใช้ปิดภาพเคลื่อนไหวในมือถือ */
export function Sweep({ size = 196, stroke = 10 }: { size?: number; stroke?: number }) {
  const c = useColors();
  const still = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!still) turn.set(withRepeat(withTiming(360, { duration: 1600, easing: Easing.linear }), -1));
    return () => cancelAnimation(turn);
  }, [turn, still]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  const r = (size - stroke) / 2;
  const around = 2 * Math.PI * r;
  return (
    <View aria-hidden style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute' }, spin]}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.surface3} strokeWidth={stroke} />
          <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.text} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${around * 0.22} ${around}`} />
        </Svg>
      </Animated.View>
      <BandPicture width={size * 0.56} />
    </View>
  );
}

const STEPS = ['Connecting', 'Verifying', 'ReadingCapabilities'] as const;

export function ConnectSteps({ band }: { band: Band }) {
  const t = useT();
  const now = STEPS.findIndex((s) => s === band.state);
  return (
    <Card>
      {STEPS.map((step, i) => (
        <View key={step} accessible aria-busy={i === now} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
          <Icon name={i < now ? 'circle-check' : i === now ? 'loader-circle' : 'circle-dashed'} size={24} tone={i < now ? 'good' : i === now ? 'text' : 'text3'} />
          <View style={{ flex: 1 }}>
            <Text kind="label" tone={i > now ? 'text3' : 'text'}>{t(`connect.${step}`)}</Text>
            {i === 0 ? <Text kind="caption" tone="text2">{t('connect.limit')}</Text> : null}
          </View>
        </View>
      ))}
    </Card>
  );
}

export function FoundList({ found, onPick }: { found: readonly FoundDevice[]; onPick: (device: FoundDevice) => void | Promise<unknown> }) {
  const t = useT();
  const format = useFormat();
  return (
    <List>
      {found.map((d) => (
        <NavRow
          key={d.id} icon={d.veepooSignal || d.connectedElsewhere ? 'watch' : 'bluetooth'} name={d.name ?? t('band.unnamed')} onPress={() => onPick(d)}
          sub={[d.rssi === null ? null : `${t(`signal.${signalStrength(d.rssi)}`)} · ${format.number(d.rssi)} dBm`, d.veepooSignal ? t('setup.sameFamily') : null, d.connectedElsewhere ? t('setup.inUse') : null].filter(Boolean).join(' · ')}
        />
      ))}
    </List>
  );
}

const PROBLEM_ICON: Partial<Record<ProblemCode, IconName>> = {
  bluetoothOff: 'bluetooth-off', bluetoothUnsupported: 'bluetooth-off', noPermission: 'lock', notFound: 'search-x', lost: 'unplug', cannotConnect: 'unplug', notInBuild: 'info',
};
const CHECKS = [['battery-charging', 'setup.charge'], ['smartphone', 'setup.close'], ['unplug', 'setup.closeGBand']] as const;

/** สามข้อที่แก้ปัญหาส่วนใหญ่ได้ ใช้ทั้งก่อนค้นหาและเมื่อหาไม่พบ */
export function Checks() {
  const t = useT();
  return <List>{CHECKS.map(([icon, text]) => <InfoRow key={text} icon={icon} name={t(text)} />)}</List>;
}

/** บอกปัญหาเป็นภาษาคน พร้อมปุ่มที่แก้ได้จริง */
export function BandProblem({ band, onSearch, more = [] }: { band: Band; onSearch: (everything?: boolean) => void | Promise<unknown>; more?: readonly ButtonProps[] }) {
  const t = useT();
  if (!band.problem) return null;
  const { code, remedy } = band.problem;
  const actions: ButtonProps[] =
    remedy === 'openSettings' && canOpenSettings ? [{ text: t('setup.openSettings'), icon: 'settings', onPress: commands.openSettings }]
      : remedy === 'none' ? []
        : [{ text: t('setup.searchAgain'), icon: 'refresh-cw', onPress: () => onSearch(false) }];
  // บางเบราว์เซอร์ค้นหาด้วยรหัสผู้ผลิตไม่ได้ การดูทุกเครื่องจึงเป็นทางออกของทั้งสองปัญหา
  if ((code === 'notFound' || code === 'scanFailed') && !band.everything) actions.push({ text: t('setup.everything'), kind: 'secondary', onPress: () => onSearch(true) });
  return (
    <StateView icon={PROBLEM_ICON[code] ?? 'triangle-alert'} title={t(`problem.${code}`)} body={t(`problem.${code}How`)} actions={[...actions, ...more]}>
      {code === 'notFound' || code === 'cannotConnect' ? <Checks /> : null}
    </StateView>
  );
}

export function CapabilityRows({ list }: { list: readonly Capability[] }) {
  const t = useT();
  return <List inset={16}>{list.map((c) => <InfoRow key={c.type} name={t(`loop.${c.type}`)} right={<CapabilityTag status={c.status} />} />)}</List>;
}
