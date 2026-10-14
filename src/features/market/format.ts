import type { TFunction } from 'i18next';

import { formatDate, formatTime } from '@/lib/dates';
import type { Booking, BookingStatus, QuoteRequest } from '@/lib/types';

type Ref = {
  eventName: (id?: string | null) => string;
  projectName: (id?: string | null) => string;
  categoryName: (id?: string | null) => string;
  cityName: (id?: string | null) => string;
};

/** "Wedding" / "Video editing" — what the job is. */
export function jobTitle(r: Pick<QuoteRequest, 'event_type_id' | 'project_type_id' | 'category_id'>, ref: Ref) {
  return ref.eventName(r.event_type_id) || ref.projectName(r.project_type_id) || ref.categoryName(r.category_id);
}

/** "Sat 14 Nov · 4:00 PM · Batroun · 8 hours" or "Due Sat 14 Nov" for remote. */
export function jobLine(
  r: Pick<QuoteRequest, 'work_mode' | 'job_date' | 'start_time' | 'hours' | 'city_id'>,
  ref: Ref,
  t: TFunction,
  opts: { year?: boolean; hours?: boolean } = {},
) {
  if (r.work_mode === 'remote') return t('job.dueOn', { date: formatDate(r.job_date, { year: opts.year }) });
  return [
    formatDate(r.job_date, { year: opts.year }),
    formatTime(r.start_time),
    ref.cityName(r.city_id),
    opts.hours !== false && r.hours ? t('common.hours', { count: r.hours }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export const ACTIVE_STATUSES: BookingStatus[] = ['confirmed', 'paid_in_full', 'awaiting_confirmation', 'disputed'];
export const isActive = (b: Booking) => ACTIVE_STATUSES.includes(b.status);
