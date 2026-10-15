import { Image, type ImageSource } from 'expo-image';
import { Heart, Star } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatUsd } from '@/lib/money';
import { colors, radius } from '@/theme/tokens';

import { Avatar, VerifiedBadge } from './Avatar';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type CreativeSummary = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  verified?: boolean;
  category: string;
  city: string;
  fromPrice: string | number;
  rating?: number;
  reviewCount?: number;
  jobsDone?: number;
  replyTime?: string;
  photos: ImageSource[];
  badges?: { label: string; tone: 'success' | 'sand' }[];
  saved?: boolean;
};

function HeartButton({ saved, onPress, label }: { saved?: boolean; onPress?: () => void; label: string }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!saved }}
      onPress={onPress}
      style={{
        position: 'absolute',
        top: 10,
        end: 10,
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(255,255,255,0.92)',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Heart size={18} color={saved ? colors.amber : colors.ink} fill={saved ? colors.amber : 'transparent'} strokeWidth={1.8} />
    </PressableScale>
  );
}

function RatingLine({ rating, count }: { rating?: number; count?: number }) {
  if (rating === undefined) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Star size={13} color={colors.star} fill={colors.star} strokeWidth={1.5} />
      <Text variant="captionStrong" ltr>
        {rating.toFixed(1)}
        {count !== undefined ? <Text variant="caption" color="ink2">{` (${count})`}</Text> : null}
      </Text>
    </View>
  );
}

type CardProps = { creative: CreativeSummary; onPress?: () => void; onToggleSave?: () => void };

/** Search result card: 3-photo mosaic (2:1, 3px gaps, 203h) + details. */
export function CreativeCard({ creative: c, onPress, onToggleSave }: CardProps) {
  const { t } = useTranslation();
  const [p0, p1, p2] = c.photos;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={c.name}
      onPress={onPress}
      style={{ backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}
    >
      <View style={{ height: 203, flexDirection: 'row', gap: 3 }}>
        <Image source={p0} style={{ flex: 2 }} contentFit="cover" />
        <View style={{ flex: 1, gap: 3 }}>
          <Image source={p1 ?? p0} style={{ flex: 1 }} contentFit="cover" />
          <Image source={p2 ?? p0} style={{ flex: 1 }} contentFit="cover" />
        </View>
        <HeartButton saved={c.saved} onPress={onToggleSave} label={t('common.favorite')} />
      </View>
      <View style={{ padding: 14, gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Avatar name={c.name} id={c.id} uri={c.avatarUrl} size={38} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
                {c.name}
              </Text>
              {c.verified ? <VerifiedBadge label={t('common.verified')} /> : null}
            </View>
            <Text variant="caption" color="ink2" numberOfLines={1}>
              {`${c.category} · ${c.city}`}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text variant="caption" color="ink3">
              {t('common.from')}
            </Text>
            <Text variant="bodyStrong" style={{ fontSize: 16 }} ltr>
              {formatUsd(c.fromPrice)}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <RatingLine rating={c.rating} count={c.reviewCount} />
          {c.jobsDone !== undefined ? <Text variant="caption" color="ink2">{`· ${t('explore.jobs', { count: c.jobsDone })}`}</Text> : null}
          {c.replyTime ? <Text variant="caption" color="ink2">{`· ${c.replyTime}`}</Text> : null}
        </View>
        {c.badges?.length ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {c.badges.slice(0, 2).map((b) => (
              <View
                key={b.label}
                style={{
                  backgroundColor: b.tone === 'success' ? colors.successSoft : colors.sand,
                  borderRadius: radius.pill,
                  paddingHorizontal: 9,
                  paddingVertical: 4,
                }}
              >
                <Text variant="captionStrong" style={{ fontSize: 11.5, color: b.tone === 'success' ? colors.success : colors.ink2 }}>
                  {b.label}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </PressableScale>
  );
}

/** Horizontal-list tile: 250w, 270h photo. */
export function CreativeTile({ creative: c, onPress, onToggleSave }: CardProps) {
  const { t } = useTranslation();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={c.name} onPress={onPress} style={{ width: 250, gap: 8 }}>
      <View>
        <Image source={c.photos[0]} style={{ width: 250, height: 270, borderRadius: radius.card }} contentFit="cover" />
        <HeartButton saved={c.saved} onPress={onToggleSave} label={t('common.favorite')} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
          {c.name}
        </Text>
        {c.verified ? <VerifiedBadge label={t('common.verified')} /> : null}
      </View>
      <Text variant="caption" color="ink2" numberOfLines={1} style={{ marginTop: -6 }}>
        {`${c.category} · ${c.city}`}
      </Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <RatingLine rating={c.rating} count={c.reviewCount} />
        <Text variant="captionStrong" ltr>{`${t('common.from')} ${formatUsd(c.fromPrice)}`}</Text>
      </View>
    </PressableScale>
  );
}
