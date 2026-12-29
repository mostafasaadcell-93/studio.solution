import type { LucideIcon } from 'lucide-react-native';
import { Image } from 'expo-image';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useLanguage } from '@/i18n';
import { colors } from '@/theme/tokens';

import { Text } from './Text';

type IconProps = { size?: number; color?: string; strokeWidth?: number };

/** Custom drone icon — path copied from design/screens/02-home.html. */
export function DroneIcon({ size = 24, color = colors.ink, strokeWidth = 1.8 }: IconProps) {
  const s = { stroke: color, strokeWidth, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={9} y={9} width={6} height={6} rx={1.5} {...s} />
      <Circle cx={5} cy={5} r={2.5} {...s} />
      <Circle cx={19} cy={5} r={2.5} {...s} />
      <Circle cx={5} cy={19} r={2.5} {...s} />
      <Circle cx={19} cy={19} r={2.5} {...s} />
      <Path d="M7 7l2 2M17 7l-2 2M7 17l2-2M17 17l-2-2" {...s} />
    </Svg>
  );
}

/** The ClientTalentLink app icon (rounded square). */
export function LogoMark({ size = 28 }: { size?: number }) {
  return <Image source={require('../../../assets/images/logo-app.png')} style={{ width: size, height: size, borderRadius: size * 0.22 }} contentFit="cover" accessibilityIgnoresInvertColors />;
}

export function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <LogoMark />
      <Text variant="heading" style={{ fontFamily: 'Fraunces_600SemiBold', fontSize: 19 }} color={onDark ? 'inkOnDark' : 'ink'}>
        ClientTalentLink
      </Text>
    </View>
  );
}

/** Chevrons, back arrows, send — flipped in RTL (DESIGN_SYSTEM §8). */
export function DirectionalIcon({ icon: Icon, size = 20, color = colors.ink, strokeWidth = 1.8 }: IconProps & { icon: LucideIcon }) {
  const { isRTL } = useLanguage();
  return (
    <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Icon size={size} color={color} strokeWidth={strokeWidth} />
    </View>
  );
}
