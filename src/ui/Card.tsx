// การ์ด หัวข้อ และรายการแถว
import { Children, isValidElement, useId, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { TextButton, useBusy, type Action } from './Button';
import { Switch } from './Choice';
import { Icon, type IconName } from './Icon';
import { useT } from '@/i18n';
import { linkProps } from './system';
import { describedBy, Text } from './Text';
import { useColors, useOnSheet } from './theme';
import { layout, radius, type Tone } from './tokens';

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ backgroundColor: c.surface, borderRadius: radius.card, padding: layout.cardPadding, gap: 16 }, style]}>{children}</View>;
}

/** การ์ดที่กดแล้วเปิดหน้ารายละเอียด ชื่อที่อ่านให้ฟังต้องมีค่าหลักอยู่ด้วย */
export function CardButton({ label, onPress, children, style }: { label: string; onPress: Action; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const [busy, press] = useBusy(onPress);
  return (
    <Pressable
      onPress={press}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [{ backgroundColor: c.surface, borderRadius: radius.card, padding: layout.cardPadding, gap: 12, opacity: pressed ? 0.72 : 1 }, style]}
    >
      {children}
    </Pressable>
  );
}

export function Section({ title, action, children }: { title: string; action?: { text: string; onPress: Action; label?: string }; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 }}>
        <Text kind="heading" heading style={{ flex: 1 }}>{title}</Text>
        {action ? <TextButton text={action.text} label={action.label} onPress={action.onPress} /> : null}
      </View>
      {children}
    </View>
  );
}

/** แถวคั่นด้วยเส้นบาง ไม่มีเส้นที่หัวและท้าย */
export function List({ children, inset = 56 }: { children: ReactNode; inset?: number }) {
  const onSheet = useOnSheet();
  const c = useColors();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={{ backgroundColor: onSheet ? c.surface3 : c.surface, borderRadius: radius.card, overflow: 'hidden' }}>
      {rows.map((row, i) => (
        <View key={row.key ?? i}>
          {i ? <View style={{ height: 1, backgroundColor: onSheet ? c.line : c.surface2, marginLeft: inset }} /> : null}
          {row}
        </View>
      ))}
    </View>
  );
}

const ROW: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: layout.rowDouble, paddingVertical: 12, paddingLeft: 16, paddingRight: 12 };

function RowText({ name, sub, subId, tone = 'text' }: { name: string; sub?: string; subId?: string; tone?: Tone }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text kind="label" tone={tone}>{name}</Text>
      {sub ? <Text id={subId} kind="caption" tone="text2">{sub}</Text> : null}
    </View>
  );
}

const Lead = ({ icon, tone = 'text2' }: { icon?: IconName; tone?: Tone }) =>
  icon ? <View style={{ width: 24, alignItems: 'center' }}><Icon name={icon} size={22} tone={tone} /></View> : null;

/** แถวที่พาไปหน้าอื่นหรือเปิดแผ่น */
export function NavRow({ icon, name, sub, onPress, right, danger = false, chevron = true }: {
  icon?: IconName; name: string; sub?: string; onPress: Action; right?: ReactNode; danger?: boolean; chevron?: boolean;
}) {
  const [busy, press] = useBusy(onPress);
  return (
    <Pressable
      onPress={press}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={sub ? `${name} ${sub}` : name}
      style={({ pressed }) => [ROW, { opacity: pressed ? 0.72 : 1 }]}
    >
      <Lead icon={icon} tone={danger ? 'low' : 'text2'} />
      <RowText name={name} sub={sub} tone={danger ? 'low' : 'text'} />
      {right}
      {chevron ? <Icon name="chevron-right" size={18} tone="text3" /> : null}
    </Pressable>
  );
}

/** แถวที่เปิดเว็บ แอปอื่น หรือโทรออก ลูกศรชี้ออกบอกว่าจะออกจากแอปนี้ */
export function LinkRow({ icon, name, sub, url }: { icon?: IconName; name: string; sub?: string; url: string }) {
  const t = useT();
  return (
    <Pressable
      {...linkProps(url)}
      accessibilityRole="link"
      accessibilityLabel={[name, sub, t('link.outside')].filter(Boolean).join(' ')}
      style={({ pressed }) => [ROW, { opacity: pressed ? 0.72 : 1 }]}
    >
      <Lead icon={icon} />
      <RowText name={name} sub={sub} />
      <Icon name="external-link" size={18} tone="text3" />
    </Pressable>
  );
}

/** แถวบอกข้อมูลเฉย ๆ กดไม่ได้และไม่มีลูกศร */
export function InfoRow({ icon, name, sub, value, right, tone }: { icon?: IconName; name: string; sub?: string; value?: string; right?: ReactNode; tone?: Tone }) {
  return (
    <View accessible style={[ROW, { minHeight: sub ? layout.rowDouble : layout.rowSingle, paddingVertical: 8, paddingRight: 16 }]}>
      <Lead icon={icon} tone={tone} />
      {value === undefined ? (
        <RowText name={name} sub={sub} />
      ) : (
        <>
          <Text kind="label" weight={400} tone="text2" style={{ flexShrink: 1 }}>{name}</Text>
          <Text kind="label" align="right" selectable style={{ flex: 1 }}>{value}</Text>
        </>
      )}
      {right}
    </View>
  );
}

/** กดได้ทั้งแถว ไม่ใช่เฉพาะตัวสวิตช์ */
export function ToggleRow({ icon, name, sub, on, onChange, disabled = false }: {
  icon?: IconName; name: string; sub?: string; on: boolean; onChange: (on: boolean) => void | Promise<unknown>; disabled?: boolean;
}) {
  const [busy, press] = useBusy(() => onChange(!on));
  const subId = useId();
  return (
    <Pressable
      onPress={press}
      disabled={disabled || busy}
      accessibilityRole="switch"
      accessibilityLabel={name}
      accessibilityHint={sub}
      {...describedBy(sub ? subId : undefined)}
      aria-checked={on}
      aria-disabled={disabled || busy}
      style={[ROW, { paddingVertical: 8, paddingRight: 16, opacity: disabled ? 0.4 : 1 }]}
    >
      <Lead icon={icon} />
      <RowText name={name} sub={sub} subId={subId} />
      <Switch on={on} />
    </Pressable>
  );
}
