import { differenceInCalendarDays, differenceInMinutes, parseISO } from 'date-fns';
import { formatInTimeZone, toZonedTime } from 'date-fns-tz';

import i18n from '@/i18n';

// Every date rule uses Beirut time (PRODUCT_SPEC §2).
export const TZ = 'Asia/Beirut';

const locale = () => (i18n.language === 'ar' ? 'ar-LB' : 'en-GB');
// Times use en-US so English shows "4:00 PM" (12-hour, capital AM/PM) as in the mockups.
const timeLocale = () => (i18n.language === 'ar' ? 'ar-LB' : 'en-US');

/** Today's date in Beirut as 'YYYY-MM-DD'. */
export function todayBeirut(): string {
  return formatInTimeZone(new Date(), TZ, 'yyyy-MM-dd');
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** A 'YYYY-MM-DD' job date → "Sat, 14 Nov 2026" (localized, Latin digits). */
export function formatDate(iso: string | null | undefined, opts: { weekday?: boolean; year?: boolean } = {}): string {
  if (!iso) return '';
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return new Intl.DateTimeFormat(`${locale()}-u-nu-latn`, {
    weekday: opts.weekday === false ? undefined : 'short',
    day: 'numeric',
    month: 'short',
    year: opts.year ? 'numeric' : undefined,
    timeZone: 'UTC',
  }).format(d);
}

/** '16:00:00' → "4:00 PM". */
export function formatTime(t: string | null | undefined): string {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const d = new Date(Date.UTC(2000, 0, 1, h, m));
  return new Intl.DateTimeFormat(`${timeLocale()}-u-nu-latn`, { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' }).format(d);
}

/** A timestamp → "3 Oct, 4:20 PM" in Beirut. */
export function formatDateTime(ts: string | null | undefined): string {
  if (!ts) return '';
  const d = parseISO(ts);
  const day = new Intl.DateTimeFormat(`${locale()}-u-nu-latn`, { day: 'numeric', month: 'short', timeZone: TZ }).format(d);
  return `${day}, ${formatClock(ts)}`;
}

export function formatClock(ts: string): string {
  return new Intl.DateTimeFormat(`${timeLocale()}-u-nu-latn`, { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TZ }).format(parseISO(ts));
}

/** Calendar days from today (Beirut) to a job date; negative if past. */
export function daysUntil(iso: string): number {
  return differenceInCalendarDays(new Date(`${iso}T12:00:00Z`), new Date(`${todayBeirut()}T12:00:00Z`));
}

/** Remaining time until a timestamp as { hours, minutes, expired }. */
export function timeLeft(ts: string) {
  const mins = differenceInMinutes(parseISO(ts), new Date());
  return { expired: mins <= 0, hours: Math.max(0, Math.floor(mins / 60)), minutes: Math.max(0, mins % 60), totalMinutes: mins };
}

/** Beirut-local hour now (0–23), used for the greeting. */
export function beirutHour(): number {
  return toZonedTime(new Date(), TZ).getHours();
}

export function monthKey(iso: string) {
  return iso.slice(0, 7);
}
