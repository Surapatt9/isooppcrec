// ช่องกรอกที่มีชื่ออยู่เหนือช่องเสมอ ข้อผิดพลาดอยู่ใต้ช่องและบอกวิธีแก้
import { useId, useState, type Ref } from 'react';
import { TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { useT } from '@/i18n';
import { IconButton } from './Button';
import { describedBy, Text } from './Text';
import { useColors, useIsDark } from './theme';
import { fonts, radius, touch, type } from './tokens';

export type FieldKind = 'text' | 'whole' | 'decimal' | 'email' | 'password' | 'newPassword' | 'code' | 'search';

const INPUT: Record<FieldKind, TextInputProps> = {
  text: {},
  whole: { inputMode: 'numeric' },
  decimal: { inputMode: 'decimal' },
  email: { inputMode: 'email', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email', textContentType: 'username' },
  password: { autoCapitalize: 'none', autoCorrect: false, autoComplete: 'current-password', textContentType: 'password' },
  newPassword: { autoCapitalize: 'none', autoCorrect: false, autoComplete: 'new-password', textContentType: 'newPassword' },
  code: { inputMode: 'numeric', autoComplete: 'one-time-code', textContentType: 'oneTimeCode', maxLength: 6 },
  search: { inputMode: 'search', returnKeyType: 'search', autoCorrect: false },
};

export interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  kind?: FieldKind;
  unit?: string;
  placeholder?: string;
  error?: string | null;
  hint?: string;
  onSubmit?: () => void;
  ref?: Ref<TextInputInstance>;
}

export function Field({ label, value, onChange, kind = 'text', unit, placeholder, error, hint, onSubmit, ref }: FieldProps) {
  const c = useColors();
  const dark = useIsDark();
  const t = useT();
  const [shown, setShown] = useState(false);
  const [focused, setFocused] = useState(false);
  const noteId = useId();
  const secret = kind === 'password' || kind === 'newPassword';
  return (
    <View style={{ gap: 8 }}>
      <Text kind="caption" weight={500} tone="text2">{label}</Text>
      <View
        style={{
          flexDirection: 'row', alignItems: 'center', minHeight: touch.button, borderRadius: radius.control, backgroundColor: c.bg,
          borderWidth: focused || error ? 2 : 1, borderColor: error ? c.low : focused ? c.text : c.text3, paddingLeft: 16 - (focused || error ? 1 : 0),
        }}
      >
        <TextInput
          ref={ref}
          {...INPUT[kind]}
          value={value}
          onChangeText={onChange}
          onSubmitEditing={onSubmit}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          secureTextEntry={secret && !shown}
          placeholder={placeholder}
          placeholderTextColor={c.text3}
          selectionColor={c.text}
          keyboardAppearance={dark ? 'dark' : 'light'}
          accessibilityLabel={unit ? `${label} ${unit}` : label}
          accessibilityHint={error ?? hint}
          {...describedBy(error || hint ? noteId : undefined)}
          maxFontSizeMultiplier={1.6}
          style={{ flex: 1, minWidth: 0, minHeight: touch.androidMin, paddingVertical: 8, paddingRight: 8, color: c.text, fontFamily: fonts.text[400], fontSize: type.body.size }}
        />
        {unit ? <Text kind="caption" tone="text2" style={{ paddingRight: 16 }}>{unit}</Text> : null}
        {secret ? <IconButton icon={shown ? 'eye-off' : 'eye'} tone="text2" label={t(shown ? 'common.hidePassword' : 'common.showPassword')} onPress={() => setShown(!shown)} /> : null}
      </View>
      {error ? <FieldError id={noteId} text={error} /> : hint ? <Text id={noteId} kind="caption" tone="text3">{hint}</Text> : null}
    </View>
  );
}

export function FieldError({ text, id }: { text: string; id?: string }) {
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <Text id={id} kind="caption" tone="low">{text}</Text>
    </View>
  );
}

/** รับทั้งเลขอารบิก เลขไทย และจุลภาคคั่นหลัก คืน null เมื่อไม่ใช่ตัวเลข */
export function parseNumber(text: string): number | null {
  const plain = text.trim().replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50));
  if (!plain) return null;
  // 64,2 คือทศนิยมแบบบางภาษา ส่วน 1,200 คือคั่นหลักพัน
  const normal = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(plain) ? plain.replace(/,/g, '') : plain.replace(',', '.');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(normal) ? Number(normal) : null;
}
