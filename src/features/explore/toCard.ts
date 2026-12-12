import type { TFunction } from 'i18next';

import { photoSource, replyTimeLabel } from '@/components/app/bits';
import type { CreativeSummary } from '@/components/ui';
import { badgeLabels } from '@/features/market/badges';
import { publicUrl } from '@/lib/storage';
import type { SearchResult } from '@/lib/types';

type Ref = { categoryName: (id?: string | null) => string; specialtyName: (id?: string | null) => string; cityName: (id?: string | null) => string; governorateName: (id?: string | null) => string };

/** Search row → CreativeCard props. */
export function toCard(r: SearchResult, ref: Ref, t: TFunction, opts: { saved?: boolean; date?: string | null; governorate?: string | null; specialty?: string | null } = {}): CreativeSummary {
  const badges: CreativeSummary['badges'] = [];
  if (opts.date) badges.push({ label: t('explore.freeOnDate'), tone: 'success' });
  if (opts.governorate && !r.serves_area && r.travels) badges.push({ label: t('explore.travelsTo', { place: ref.governorateName(opts.governorate) }), tone: 'sand' });
  else if (r.travels && !opts.governorate) badges.push({ label: t('explore.travels'), tone: 'sand' });
  // Earned badges first, then context (the card shows at most 2).
  badges.unshift(...badgeLabels(r, t).map((b) => ({ label: b.label, tone: 'success' as const })));
  // The specialty you filtered by goes first: it's why this creative is in the list.
  if (opts.specialty && r.specialty_ids?.includes(opts.specialty)) badges.unshift({ label: ref.specialtyName(opts.specialty), tone: 'sand' });
  return {
    id: r.id,
    name: r.full_name,
    avatarUrl: publicUrl('avatars', r.avatar_path),
    verified: true,
    category: r.headline || ref.specialtyName(r.specialty_ids?.[0]) || ref.categoryName(r.category_id),
    city: ref.cityName(r.base_city_id),
    fromPrice: r.starting_price_usd ?? 0,
    rating: r.rating_count ? Number(r.rating_avg) : undefined,
    reviewCount: r.rating_count || undefined,
    jobsDone: r.jobs_done || undefined,
    replyTime: replyTimeLabel(r.median_reply_minutes, t) ?? undefined,
    photos: [0, 1, 2].map((i) => photoSource(r.photos[i] ?? r.photos[0], `${r.id}-${i}`)),
    badges,
    saved: opts.saved,
  };
}
