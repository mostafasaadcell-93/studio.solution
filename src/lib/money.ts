// Display helpers for USD amounts. The database does all real money math
// (numeric(12,2)); the app only formats, and computes *previews* that mirror
// server rules (see docs/PAYMENTS.md §1). Never use floats for money logic.

/** Parse "1200.5", "1200.50", 1200.5 into integer cents. Throws on bad input. */
export function toCents(amount: string | number): number {
  const s = typeof amount === 'number' ? amount.toFixed(2) : amount.trim();
  const m = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) throw new Error(`Invalid money amount: ${amount}`);
  const cents = Number(m[2]) * 100 + Number((m[3] ?? '0').padEnd(2, '0'));
  return m[1] ? -cents : cents;
}

/** "$1,200" when whole, "$1,200.50" otherwise. Always Latin digits. */
export function formatUsd(amount: string | number, opts: { signed?: boolean } = {}): string {
  const cents = toCents(amount);
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const rest = abs % 100;
  const body = rest === 0 ? `$${dollars}` : `$${dollars}.${rest.toString().padStart(2, '0')}`;
  if (cents < 0) return `−${body}`;
  return opts.signed && cents > 0 ? `+${body}` : body;
}

/**
 * PREVIEW ONLY — mirrors PRODUCT_SPEC §6 rounding so the UI can show a breakdown
 * before the server confirms. The server snapshot is the real value.
 */
export function previewSplit(priceUsd: string | number, depositRate = 0.3, commissionRate = 0.1) {
  const price = toCents(priceUsd);
  const deposit = Math.round(price * depositRate);
  const commission = Math.round(price * commissionRate);
  return {
    price,
    deposit,
    balance: price - deposit,
    commission,
    creativeShare: price - commission,
  };
}

export const centsToUsd = (cents: number) => (cents / 100).toFixed(2);
