import { Image } from 'expo-image';
import { Clock, Lock, Star } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View, type StyleProp, type ImageStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Notice, StatusPill, Text, type StatusTone } from '@/components/ui';
import { timeLeft } from '@/lib/dates';
import { publicUrl } from '@/lib/storage';
import type { BookingStatus, QuoteStatus, RequestStatus } from '@/lib/types';
import { colors, radius } from '@/theme/tokens';

const placeholders = [
  require('@/assets/placeholders/gold-l.jpg'),
  require('@/assets/placeholders/sea-p.jpg'),
  require('@/assets/placeholders/rose-p.jpg'),
  require('@/assets/placeholders/dusk-l.jpg'),
  require('@/assets/placeholders/olive-p.jpg'),
  require('@/assets/placeholders/night-l.jpg'),
];

export const placeholderFor = (seed: string) => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return placeholders[Math.abs(h) % placeholders.length];
};

/** Portfolio photo from storage (falls back to a warm placeholder). */
export function Photo({ path, style, seed }: { path?: string | null; style?: StyleProp<ImageStyle>; seed?: string }) {
  const uri = publicUrl('portfolio', path);
  return (
    <Image
      source={uri ? { uri } : placeholderFor(seed ?? path ?? 'x')}
      placeholder={placeholderFor(seed ?? path ?? 'x')}
      style={[{ backgroundColor: colors.sand }, style]}
      contentFit="cover"
      transition={150}
    />
  );
}

export function photoSource(path?: string | null, seed?: string) {
  const uri = publicUrl('portfolio', path);
  return uri ? { uri } : placeholderFor(seed ?? path ?? 'x');
}

const bookingTone: Record<BookingStatus, StatusTone> = {
  awaiting_deposit: 'requested',
  confirmed: 'confirmed',
  paid_in_full: 'confirmed',
  awaiting_confirmation: 'held',
  completed: 'released',
  disputed: 'disputed',
  resolved: 'released',
  cancelled_by_client: 'cancelled',
  cancelled_by_creative: 'cancelled',
  cancelled_by_admin: 'cancelled',
  cancelled_unpaid_balance: 'cancelled',
  expired_unpaid_deposit: 'cancelled',
};

export function BookingStatusPill({ status, balanceDue }: { status: BookingStatus; balanceDue?: boolean }) {
  const { t } = useTranslation();
  if (status === 'confirmed' && balanceDue) return <StatusPill tone="balanceDue" label={t('bookingStatus.balance_due')} />;
  return <StatusPill tone={bookingTone[status]} label={t(`bookingStatus.${status}`)} />;
}

const requestTone: Record<RequestStatus, StatusTone> = {
  pending: 'requested',
  quoted: 'quoted',
  booked: 'confirmed',
  declined: 'cancelled',
  expired: 'cancelled',
  cancelled: 'cancelled',
  date_unavailable: 'cancelled',
};

export function RequestStatusPill({ status }: { status: RequestStatus }) {
  const { t } = useTranslation();
  return <StatusPill tone={requestTone[status]} label={t(`requestStatus.${status}`)} />;
}

export function QuoteStatusPill({ status }: { status: QuoteStatus }) {
  const { t } = useTranslation();
  const tone: StatusTone = status === 'sent' ? 'quoted' : status === 'accepted' ? 'confirmed' : 'cancelled';
  return <StatusPill tone={tone} label={t(`quoteStatus.${status}`)} />;
}

/** Live "Reply within 21h" / "Expires in 47h" countdown, refreshes every minute. */
export function Countdown({ to, kind }: { to: string; kind: 'reply' | 'expires' | 'left' }) {
  const { t } = useTranslation();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 60_000);
    return () => clearInterval(id);
  }, []);
  const left = timeLeft(to);
  const label = left.expired
    ? t('countdown.expired')
    : left.hours >= 1
      ? t(`countdown.${kind}H`, { h: left.hours })
      : t(`countdown.${kind}M`, { m: left.minutes });
  const urgent = !left.expired && left.totalMinutes < 6 * 60;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: urgent ? colors.amberSoft : colors.sand, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4, alignSelf: 'flex-start' }}>
      <Clock size={13} color={urgent ? colors.amberSoftText : colors.ink2} strokeWidth={2} />
      <Text variant="captionStrong" style={{ fontSize: 11.5, color: urgent ? colors.amberSoftText : colors.ink2 }}>
        {label}
      </Text>
    </View>
  );
}

export function Rating({ avg, count, size = 13 }: { avg: number | string; count?: number; size?: number }) {
  const { t } = useTranslation();
  const n = Number(avg);
  if (!count) {
    return (
      <Text variant="caption" color="ink2">
        {t('profile.newCreative')}
      </Text>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Star size={size} color={colors.star} fill={colors.star} strokeWidth={1.5} />
      <Text variant="captionStrong" ltr>
        {n.toFixed(1)}
        <Text variant="caption" color="ink2">{` (${count})`}</Text>
      </Text>
    </View>
  );
}

export function LockNotice() {
  const { t } = useTranslation();
  return <Notice tone="amber" icon={Lock} title={t('contact.lockTitle')} body={t('contact.lockBody')} />;
}

export function replyTimeLabel(mins: number | null | undefined, t: (k: string, o?: Record<string, unknown>) => string) {
  if (mins === null || mins === undefined) return null;
  if (mins < 60) return t('profile.replyMins', { n: Math.max(5, Math.round(mins / 5) * 5) });
  return t('profile.replyHours', { n: Math.round(mins / 60) });
}
