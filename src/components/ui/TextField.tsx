import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { ChevronDown, Search, X, type LucideIcon } from 'lucide-react-native';
import { forwardRef, useState } from 'react';
import { Platform, TextInput, View, type TextInputProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useLanguage } from '@/i18n';
import { colors, radius } from '@/theme/tokens';
import { textStyle } from '@/theme/typography';

import { PressableScale } from './PressableScale';
import { useInSheet } from './sheetContext';
import { Text } from './Text';

type FieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string;
  helper?: string;
  /** Show "12 / 200" under the field. */
  maxLengthCounter?: boolean;
  /** Text shown before the value, e.g. "$" or "+961". */
  prefix?: string;
  /** Always left-to-right, even in Arabic (phone numbers, prices). */
  ltr?: boolean;
};

/** 56px field with the overline label inside the box (DESIGN_SYSTEM §3). */
export const TextField = forwardRef<TextInput, FieldProps>(function TextField(
  { label, error, helper, maxLengthCounter, prefix, ltr, multiline, value, maxLength, onFocus, onBlur, ...rest },
  ref,
) {
  const [focused, setFocused] = useState(false);
  // Same props; the sheet version tells the bottom sheet to move above the keyboard (phones only).
  const Input = (useInSheet() && Platform.OS !== 'web' ? BottomSheetTextInput : TextInput) as typeof TextInput;
  const { isArabic } = useLanguage();
  const borderColor = error ? colors.danger : focused ? colors.ink : colors.line;

  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          minHeight: multiline ? 104 : 56,
          borderRadius: radius.input,
          backgroundColor: colors.surface,
          borderWidth: focused || error ? 1.5 : 1,
          borderColor,
          paddingHorizontal: 14,
          paddingTop: 8,
          paddingBottom: multiline ? 10 : 6,
        }}
      >
        <Text variant="overline" color="ink3" style={{ fontSize: 11 }} numberOfLines={1}>
          {label}
        </Text>
        <View style={{ flexDirection: ltr && isArabic ? 'row-reverse' : 'row', alignItems: multiline ? 'flex-start' : 'center', gap: 4 }}>
          {prefix ? (
            <Text variant="bodyStrong" color="ink2" ltr>
              {prefix}
            </Text>
          ) : null}
          <Input
            ref={ref}
            {...rest}
            value={value}
            maxLength={maxLength}
            multiline={multiline}
            placeholderTextColor={colors.ink3}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            style={[
              textStyle('bodyStrong', isArabic),
              {
                flex: 1,
                padding: 0,
                minHeight: 22,
                textAlign: isArabic && !ltr ? 'right' : 'left',
                writingDirection: ltr ? 'ltr' : 'auto',
                textAlignVertical: multiline ? 'top' : 'center',
                outlineStyle: 'none',
              } as object,
            ]}
          />
        </View>
      </View>
      {error || helper || maxLengthCounter ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Text variant="caption" color={error ? 'danger' : 'ink3'} style={{ flex: 1 }}>
            {error ?? helper ?? ''}
          </Text>
          {maxLengthCounter && maxLength ? (
            <Text variant="caption" color="ink3" ltr>
              {`${value?.length ?? 0} / ${maxLength}`}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

type SearchProps = Omit<TextInputProps, 'style'> & { onClear?: () => void };

/** 52px search field with icon and clear button. */
export const SearchField = forwardRef<TextInput, SearchProps>(function SearchField({ value, onClear, ...rest }, ref) {
  const { isArabic } = useLanguage();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={{
        height: 52,
        borderRadius: radius.input,
        backgroundColor: colors.surface,
        borderWidth: focused ? 1.5 : 1,
        borderColor: focused ? colors.ink : colors.line,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <Search size={19} color={colors.ink2} strokeWidth={1.8} />
      <TextInput
        ref={ref}
        {...rest}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholderTextColor={colors.ink3}
        style={[
          textStyle('body', isArabic),
          { flex: 1, padding: 0, textAlign: isArabic ? 'right' : 'left', outlineStyle: 'none' } as object,
        ]}
      />
      {value && onClear ? (
        <PressableScale
          onPress={onClear}
          accessibilityLabel={t('common.close')}
          hitSlop={12}
          style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' }}
        >
          <X size={13} color={colors.ink2} strokeWidth={2.2} />
        </PressableScale>
      ) : null}
    </View>
  );
});

type SelectProps = {
  label: string;
  value?: string;
  placeholder?: string;
  onPress?: () => void;
  icon?: LucideIcon;
  error?: string;
};

/** Looks like TextField with a chevron; opens a bottom sheet. */
export function SelectField({ label, value, placeholder, onPress, icon: Icon, error }: SelectProps) {
  return (
    <View style={{ gap: 6 }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ?? placeholder ?? ''}`}
        onPress={onPress}
        style={{
          height: 56,
          borderRadius: radius.input,
          backgroundColor: colors.surface,
          borderWidth: error ? 1.5 : 1,
          borderColor: error ? colors.danger : colors.line,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        }}
      >
        {Icon ? <Icon size={18} color={colors.ink2} strokeWidth={1.8} /> : null}
        <View style={{ flex: 1 }}>
          <Text variant="overline" color="ink3" style={{ fontSize: 11 }} numberOfLines={1}>
            {label}
          </Text>
          <Text variant="bodyStrong" color={value ? 'ink' : 'ink3'} numberOfLines={1}>
            {value ?? placeholder ?? ''}
          </Text>
        </View>
        <ChevronDown size={18} color={colors.ink2} strokeWidth={1.8} />
      </PressableScale>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
