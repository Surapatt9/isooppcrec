// การตั้งค่า ทุกอย่างบันทึกทันทีที่เลือก
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useDisplay, useFormat, useT, type TextKey } from '@/i18n';
import { changeDisplay, useSettings, type Display } from '@/queries/useSettings';
import { List, Section } from '@/ui/Card';
import { Segmented, type Option } from '@/ui/Choice';
import { GoalSteppers } from '@/ui/forms/GoalsSheet';
import { Screen } from '@/ui/Screen';
import { ReadFailed } from '@/ui/StateView';
import { Text } from '@/ui/Text';
import { useColors } from '@/ui/theme';
import { colors, radius } from '@/ui/tokens';

export default function SettingsScreen() {
  const t = useT();
  const format = useFormat();
  const display = useDisplay();
  const settings = useSettings();
  const pick = <K extends keyof Display>(key: K, name: TextKey, options: readonly Option<Display[K] & string>[]) => (
    <SettingRow name={t(name)}>
      <Segmented label={t(name)} options={options} value={display[key] as Display[K] & string} onChange={(value) => void changeDisplay({ [key]: value })} />
    </SettingRow>
  );
  const unit = <T extends string>(value: T) => ({ value, label: format.unitName(value) });
  return (
    <Screen title={t('settings.title')}>
      {settings.failed ? <ReadFailed onRetry={settings.reload} /> : null}
      <Section title={t('settings.theme')}>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('settings.theme')} style={{ flexDirection: 'row', gap: 12 }}>
          {(['dark', 'light', 'system'] as const).map((theme) => <ThemeCard key={theme} theme={theme} on={display.theme === theme} />)}
        </View>
      </Section>
      {settings.data ? (
        <Section title={t('goal.title')}>
          <View style={{ gap: 4 }}><GoalSteppers goals={settings.data.preferences.goals} /></View>
        </Section>
      ) : null}
      <Section title={t('settings.units')}>
        <List inset={16}>
          {pick('distance', 'type.distance', [unit('km'), unit('mi')])}
          {pick('weight', 'type.weight', [unit('kg'), unit('lb')])}
          {pick('temperature', 'settings.temperature', [unit('°C'), unit('°F')])}
          {pick('glucose', 'type.blood_glucose', [unit('mg/dL'), unit('mmol/L')])}
        </List>
      </Section>
      <Section title={t('settings.languageAndDate')}>
        <List inset={16}>
          <SettingRow name={t('settings.language')}>
            {/* ปีที่แสดงเปลี่ยนตามภาษาให้ก่อน แล้วเลือกเองใหม่ได้ */}
            <Segmented
              label={t('settings.language')} options={[{ value: 'th', label: 'ไทย' }, { value: 'en', label: 'English' }]} value={display.language}
              onChange={(language) => void changeDisplay({ language, calendar: language === 'th' ? 'buddhist' : 'gregorian' })}
            />
          </SettingRow>
          {pick('calendar', 'settings.calendar', [{ value: 'buddhist', label: t('settings.be') }, { value: 'gregorian', label: t('settings.ce') }])}
        </List>
      </Section>
    </Screen>
  );
}

function SettingRow({ name, children }: { name: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingVertical: 8, paddingLeft: 16, paddingRight: 8 }}>
      <Text kind="label" style={{ flexGrow: 1, flexBasis: 100 }}>{name}</Text>
      <View style={{ flexBasis: 172, flexGrow: 0 }}>{children}</View>
    </View>
  );
}

/** ตัวอย่างย่อของธีม วาดด้วยสีจริงของธีมนั้น */
function ThemeCard({ theme, on }: { theme: Display['theme']; on: boolean }) {
  const c = useColors();
  const t = useT();
  const halves = theme === 'system' ? (['dark', 'light'] as const) : ([theme] as const);
  const name = t(`theme.${theme}`);
  return (
    <Pressable onPress={() => changeDisplay({ theme })} accessibilityRole="radio" accessibilityLabel={name} aria-checked={on} style={{ flex: 1, gap: 8 }}>
      <View style={{ height: 100, borderRadius: radius.control, borderWidth: 2, borderColor: on ? c.text : c.surface3, padding: 3 }}>
        <View style={{ flex: 1, flexDirection: 'row', borderRadius: 9, overflow: 'hidden' }}>
          {halves.map((h) => (
            <View key={h} style={{ flex: 1, gap: 8, padding: 10, backgroundColor: colors[h].bg }}>
              <View style={{ height: 16, borderRadius: 4, backgroundColor: colors[h].surface3 }} />
              <View style={{ height: 8, width: '60%', borderRadius: 4, backgroundColor: colors[h].text }} />
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors[h].surface3 }} />
            </View>
          ))}
        </View>
      </View>
      <Text kind="support" weight={500} align="center" tone={on ? 'text' : 'text2'}>{name}</Text>
    </Pressable>
  );
}
