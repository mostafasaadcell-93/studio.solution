import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius } from '@/theme/tokens';

type Props = { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean };

/** White card, 1px line border, radius 20, padding 16. No shadows. */
export function Card({ children, style, padded = true }: Props) {
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: radius.card,
          padding: padded ? 16 : 0,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Ink card for money summaries and the trust banner. */
export function DarkCard({ children, style }: Props) {
  return (
    <View style={[{ backgroundColor: colors.ink, borderRadius: 22, padding: 18 }, style]}>{children}</View>
  );
}

/** Thin divider used between rows inside a card. */
export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: colors.lineSoft }, style]} />;
}
