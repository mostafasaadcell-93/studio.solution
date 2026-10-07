import { Hourglass, Info, Lock, ShieldCheck, TriangleAlert, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme/tokens';

import { Text } from './Text';

export type NoticeTone = 'amber' | 'success' | 'warning' | 'info' | 'danger';

const tones: Record<NoticeTone, { bg: string; fg: string; icon: LucideIcon }> = {
  amber: { bg: colors.amberSoft, fg: colors.amberSoftText, icon: Lock },
  success: { bg: colors.successSoft, fg: colors.success, icon: ShieldCheck },
  warning: { bg: colors.warningSoft, fg: colors.warning, icon: TriangleAlert },
  info: { bg: colors.infoSoft, fg: colors.info, icon: Hourglass },
  danger: { bg: colors.dangerSoft, fg: colors.danger, icon: Info },
};

type Props = {
  tone?: NoticeTone;
  title: string;
  body?: string;
  icon?: LucideIcon;
  /** Optional trailing element, e.g. a small "Pay" button. */
  action?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function Notice({ tone = 'amber', title, body, icon, action, style }: Props) {
  const t = tones[tone];
  const Icon = icon ?? t.icon;
  return (
    <View
      accessibilityRole="summary"
      style={[
        { backgroundColor: t.bg, borderRadius: 16, padding: 14, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
        style,
      ]}
    >
      <View style={{ paddingTop: 1 }}>
        <Icon size={18} color={t.fg} strokeWidth={1.8} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="label" style={{ color: t.fg, fontFamily: 'PlusJakartaSans_700Bold' }}>
          {title}
        </Text>
        {body ? (
          <Text variant="caption" style={{ color: t.fg, opacity: 0.9 }}>
            {body}
          </Text>
        ) : null}
      </View>
      {action}
    </View>
  );
}
