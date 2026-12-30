import type { TFunction } from 'i18next';

// Server functions raise machine codes (e.g. 'QUOTE_EXPIRED'); map them to translated text.
const KNOWN = [
  'NOT_SIGNED_IN', 'ACCOUNT_SUSPENDED', 'CLIENTS_ONLY', 'TOO_MANY_OPEN_REQUESTS', 'CREATIVE_UNAVAILABLE',
  'INVALID_CATEGORY', 'DATE_IN_PAST', 'DATE_TOO_FAR', 'MISSING_FIELDS', 'DATE_UNAVAILABLE', 'INVALID_PACKAGE',
  'DUPLICATE_REQUEST', 'REQUEST_CLOSED', 'INVALID_PRICE', 'QUOTE_NOT_AVAILABLE', 'QUOTE_EXPIRED',
  'PAYMENT_IN_PROGRESS', 'MOCK_PAYMENTS_DISABLED', 'INVALID_STATUS', 'CANNOT_CANCEL', 'TOO_EARLY_TO_DISPUTE',
  'CONTACT_INFO_BLOCKED', 'ALREADY_REVIEWED', 'REVIEW_WINDOW_CLOSED', 'BELOW_MINIMUM', 'INSUFFICIENT_FUNDS',
  'PAYOUT_ALREADY_OPEN', 'NO_WHISH_PHONE', 'ADMINS_ONLY', 'REFERENCE_REQUIRED', 'REASON_REQUIRED', 'NOTE_REQUIRED',
  'ACTIVE_BOOKINGS', 'MONEY_OWED', 'MAX_3_CATEGORIES', 'PROTECTED_FIELD', 'INVALID_AREA', 'NOT_FOUND',
  'INVALID_AMOUNT', 'INVALID_TEXT', 'NOT_PAID_IN_FULL', 'INVALID_VALUE', 'DEV_ONLY', 'ALREADY_REPLIED', 'SPECIALTY_NOT_IN_CATEGORIES', 'MAX_10_SPECIALTIES', 'CANNOT_CHANGE_SELF',
] as const;

export function errorCode(e: unknown): string | null {
  const msg = typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e ?? '');
  return KNOWN.find((k) => msg.includes(k)) ?? null;
}

export function errorMessage(e: unknown, t: TFunction): string {
  const code = errorCode(e);
  if (code) return t(`errors.${code}`);
  const msg = typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : '';
  if (/user is banned|user_banned/i.test(msg)) return t('errors.ACCOUNT_CLOSED');
  if (/invalid login credentials/i.test(msg)) return t('errors.INVALID_LOGIN');
  if (/already registered|already been registered/i.test(msg)) return t('errors.EMAIL_TAKEN');
  if (/password/i.test(msg) && /6|short|weak/i.test(msg)) return t('errors.WEAK_PASSWORD');
  if (/not authori[sz]ed|sending (confirmation|recovery|magic)|smtp|confirmation email/i.test(msg)) return t('errors.EMAIL_SEND_FAILED');
  if (/rate limit|too many requests|over_email_send_rate_limit/i.test(msg)) return t('errors.RATE_LIMITED');
  if (/network|fetch/i.test(msg)) return t('errors.NETWORK');
  return t('errors.GENERIC');
}
