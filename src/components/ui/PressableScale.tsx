import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { haptic } from '@/lib/haptics';

export type PressableScaleProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** Fire a light haptic on press (primary actions). */
  hapticOnPress?: boolean;
};

/** Every tappable thing: scale 0.98 + opacity 0.9 while pressed (DESIGN_SYSTEM §6). */
export function PressableScale({ style, hapticOnPress, onPress, disabled, accessibilityRole, ...rest }: PressableScaleProps) {
  return (
    <Pressable
      {...rest}
      accessibilityRole={accessibilityRole ?? 'button'}
      disabled={disabled}
      onPress={(e) => {
        if (hapticOnPress) haptic('light');
        onPress?.(e);
      }}
      style={({ pressed }) => [
        style,
        pressed && !disabled ? { transform: [{ scale: 0.98 }], opacity: 0.9 } : null,
      ]}
    />
  );
}
