import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'destructive';
export type ButtonSize = 'lg' | 'md' | 'sm';

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  /** Content shown after the label, e.g. a price. */
  trailing?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

const heights: Record<ButtonSize, number> = { lg: 54, md: 48, sm: 36 };

const look: Record<ButtonVariant, { bg: string; fg: keyof typeof colors; border?: string }> = {
  primary: { bg: colors.ink, fg: 'surface' },
  accent: { bg: colors.amber, fg: 'ink' }, // ink text on amber — never white
  secondary: { bg: colors.surface, fg: 'ink', border: colors.line },
  ghost: { bg: 'transparent', fg: 'ink' },
  destructive: { bg: 'transparent', fg: 'danger' },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  trailing,
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const l = look[variant];
  const isDisabled = disabled || loading;
  const fontSize = size === 'lg' ? 16 : size === 'md' ? 15 : 13.5;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      onPress={onPress}
      disabled={isDisabled}
      hapticOnPress={variant === 'primary' || variant === 'accent'}
      style={[
        styles.base,
        {
          height: heights[size],
          borderRadius: size === 'sm' ? radius.sm : radius.button,
          paddingHorizontal: size === 'sm' ? 14 : 22,
          backgroundColor: l.bg,
          borderWidth: l.border ? 1 : 0,
          borderColor: l.border,
          opacity: disabled && !loading ? 0.45 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      {/* Keep the label in the layout while loading so the width never jumps. */}
      <View style={[styles.row, loading && styles.hidden]}>
        {Icon ? <Icon size={size === 'sm' ? 16 : 18} color={colors[l.fg]} strokeWidth={1.8} /> : null}
        <Text variant="bodyStrong" color={l.fg} style={{ fontSize }} numberOfLines={1}>
          {label}
        </Text>
        {trailing}
      </View>
      {loading ? <ActivityIndicator style={StyleSheet.absoluteFill} color={colors[l.fg]} /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hidden: { opacity: 0 },
});
