import { View } from 'react-native';

import { colors, radius } from '@/theme/tokens';

import { Text } from './Text';

export type StatusTone =
  | 'requested'
  | 'quoted'
  | 'confirmed'
  | 'balanceDue'
  | 'held'
  | 'released'
  | 'disputed'
  | 'cancelled';

// Mapping from DESIGN_SYSTEM §3.
const tones: Record<StatusTone, { bg: string; fg: string }> = {
  requested: { bg: colors.sand, fg: colors.ink2 },
  quoted: { bg: colors.infoSoft, fg: colors.info },
  confirmed: { bg: colors.successSoft, fg: colors.success },
  balanceDue: { bg: colors.warningSoft, fg: colors.warning },
  held: { bg: colors.amberSoft, fg: colors.amberSoftText },
  released: { bg: colors.successSoft, fg: colors.success },
  disputed: { bg: colors.dangerSoft, fg: colors.danger },
  cancelled: { bg: colors.sand, fg: colors.ink3 },
};

export function StatusPill({ tone, label }: { tone: StatusTone; label: string }) {
  const t = tones[tone];
  return (
    <View
      style={{
        backgroundColor: t.bg,
        borderRadius: radius.pill,
        paddingHorizontal: 9,
        paddingVertical: 4,
        alignSelf: 'flex-start',
      }}
    >
      <Text variant="captionStrong" style={{ color: t.fg, fontSize: 11.5, lineHeight: 14, fontFamily: 'PlusJakartaSans_700Bold' }}>
        {label}
      </Text>
    </View>
  );
}
