import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { useLanguage } from '@/i18n';
import { colors, type ColorName } from '@/theme/tokens';
import { textStyle, type TypeVariant } from '@/theme/typography';

export type TextProps = RNTextProps & {
  variant?: TypeVariant;
  color?: ColorName;
  align?: TextStyle['textAlign'];
  /** Force Latin digits/LTR rendering for numbers and phone numbers. */
  ltr?: boolean;
};

export function Text({ variant = 'body', color = 'ink', align, ltr, style, ...rest }: TextProps) {
  const { isArabic } = useLanguage();
  return (
    <RNText
      {...rest}
      style={[
        textStyle(variant, isArabic),
        { color: colors[color], textAlign: align ?? 'auto' },
        ltr ? { writingDirection: 'ltr' } : null,
        style,
      ]}
    />
  );
}
