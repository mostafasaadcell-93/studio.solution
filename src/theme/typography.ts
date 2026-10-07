import type { TextStyle } from 'react-native';

import { colors } from './tokens';

// Font family names as registered by @expo-google-fonts in src/app/_layout.tsx.
export const fonts = {
  display: 'Fraunces_600SemiBold',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  arabicRegular: 'IBMPlexSansArabic_400Regular',
  arabicSemibold: 'IBMPlexSansArabic_600SemiBold',
} as const;

type FontFamily = (typeof fonts)[keyof typeof fonts];

/** Text presets from docs/DESIGN_SYSTEM.md §2 (Latin fonts). */
export const type = {
  display: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, letterSpacing: -0.6 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  money: { fontFamily: fonts.display, fontSize: 36, lineHeight: 42, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  moneyLg: { fontFamily: fonts.display, fontSize: 40, lineHeight: 46, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  heading: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  body: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19 },
  caption: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 17 },
  captionStrong: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 17 },
  overline: { fontFamily: fonts.bold, fontSize: 11.5, lineHeight: 15, letterSpacing: 0.5, textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;

// Arabic replaces both Fraunces and Jakarta with IBM Plex Sans Arabic (400/600).
const arabicFamily: Record<FontFamily, FontFamily> = {
  [fonts.display]: fonts.arabicSemibold,
  [fonts.regular]: fonts.arabicRegular,
  [fonts.medium]: fonts.arabicRegular,
  [fonts.semibold]: fonts.arabicSemibold,
  [fonts.bold]: fonts.arabicSemibold,
  [fonts.arabicRegular]: fonts.arabicRegular,
  [fonts.arabicSemibold]: fonts.arabicSemibold,
};

/**
 * Returns the text style for a variant, swapped to the Arabic font when needed.
 * Arabic text gets no negative letter-spacing (it breaks joined letters) and
 * a slightly taller line height.
 */
export function textStyle(variant: TypeVariant, isArabic: boolean): TextStyle {
  const base: TextStyle = { color: colors.ink, ...type[variant] };
  if (!isArabic) return base;
  const family = arabicFamily[base.fontFamily as FontFamily] ?? fonts.arabicRegular;
  return {
    ...base,
    fontFamily: family,
    letterSpacing: 0,
    textTransform: 'none',
    lineHeight: Math.round((base.lineHeight ?? (base.fontSize ?? 15) * 1.4) * 1.15),
  };
}
