// Where the app may ask to be sent back after checkout. Prevents open redirects.
//   creativehub://…            store / dev builds (app.json "scheme")
//   exp:// or exps://…         Expo Go while testing
//   http(s) origins listed in APP_WEB_ORIGINS (comma separated), default http://localhost:8081
export function isAllowedReturnUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol === 'creativehub:' || u.protocol === 'exp:' || u.protocol === 'exps:') return true;
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  const origins = (Deno.env.get('APP_WEB_ORIGINS') ?? 'http://localhost:8081')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return origins.includes(u.origin);
}

/** https bounce page on our side (Whish may refuse custom-scheme redirect URLs). */
export function bounceUrl(returnUrl: string): string {
  const u = new URL(`${Deno.env.get('SUPABASE_URL')}/functions/v1/payments-return`);
  u.searchParams.set('to', returnUrl);
  return u.toString();
}
