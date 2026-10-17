import type { TFunction } from 'i18next';

type Stats = { rating_avg: string | number; rating_count: number; median_reply_minutes: number | null };

/**
 * PRODUCT_SPEC §9: Top rated = average ≥ 4.8 with ≥ 10 reviews. Fast reply = median first reply
 * under 3 hours over the last 20 requests (median_reply_minutes is recomputed by a scheduled job).
 */
export function creativeBadges(s: Stats): ('topRated' | 'fastReply')[] {
  const out: ('topRated' | 'fastReply')[] = [];
  if (s.rating_count >= 10 && Number(s.rating_avg) >= 4.8) out.push('topRated');
  if (s.median_reply_minutes != null && s.median_reply_minutes < 180) out.push('fastReply');
  return out;
}

export function badgeLabels(s: Stats, t: TFunction) {
  return creativeBadges(s).map((b) => ({ key: b, label: t(`badges.${b}`) }));
}
