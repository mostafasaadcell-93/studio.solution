import { Image } from 'expo-image';
import { BadgeCheck } from 'lucide-react-native';
import { View } from 'react-native';

import { avatarTints, colors } from '@/theme/tokens';

import { Text } from './Text';

export type AvatarSize = 38 | 42 | 48 | 80;

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase();
}

type Props = {
  name: string;
  /** Used to pick a stable tint. Falls back to the name. */
  id?: string;
  uri?: string | null;
  size?: AvatarSize;
  /** 4px paper ring (profile header). */
  ring?: boolean;
};

export function Avatar({ name, id, uri, size = 42, ring = false }: Props) {
  const [bg, fg] = avatarTints[hash(id ?? name) % avatarTints.length];
  const ringWidth = ring ? 4 : 0;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={name}
      style={{
        width: size + ringWidth * 2,
        height: size + ringWidth * 2,
        borderRadius: (size + ringWidth * 2) / 2,
        padding: ringWidth,
        backgroundColor: colors.paper,
      }}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" />
      ) : (
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: fg, fontFamily: 'PlusJakartaSans_700Bold', fontSize: Math.round(size * 0.34) }}>{initials(name)}</Text>
        </View>
      )}
    </View>
  );
}

/** Small verified check shown next to a creative's name. */
export function VerifiedBadge({ size = 16, label }: { size?: number; label?: string }) {
  return (
    <View accessibilityLabel={label} accessibilityRole="image">
      <BadgeCheck size={size} color={colors.amberText} strokeWidth={2} />
    </View>
  );
}
