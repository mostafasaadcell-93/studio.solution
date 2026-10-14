/**
 * Lebanese numbers → E.164 (+961…). Accepts "71 234 567", "03 123 456", "+961 3 123456", "00961…".
 * Mobile: 3, 70, 71, 76, 78, 79, 81 prefixes; landlines 1, 4–9 (7 digits after the area digit).
 */
export function toE164(input: string): string | null {
  let d = input.replace(/[^\d+]/g, '');
  if (d.startsWith('+961')) d = d.slice(4);
  else if (d.startsWith('00961')) d = d.slice(5);
  else if (d.startsWith('961') && d.length > 9) d = d.slice(3);
  d = d.replace(/^\+/, '');
  if (d.startsWith('0')) d = d.slice(1);
  if (!/^\d{7,8}$/.test(d)) return null;
  if (d.length === 8 && !/^(70|71|76|78|79|81)/.test(d)) return null;
  if (d.length === 7 && !/^[1-9]/.test(d)) return null;
  return `+961${d}`;
}

/** "+96171234567" → "+961 71 234 567" (always shown LTR). */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  const d = e164.replace(/^\+961/, '');
  if (d.length === 8) return `+961 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`;
  return `+961 ${d.slice(0, 1)} ${d.slice(1, 4)} ${d.slice(4)}`;
}

export function maskPhone(e164: string | null | undefined): string {
  const f = formatPhone(e164);
  return f ? f.replace(/\d{3}( \d{3})$/, '•••$1') : '';
}
