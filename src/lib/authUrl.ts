/**
 * Reads what Supabase puts on an auth email link when it opens the app:
 *   creativehub://reset-password#access_token=…&refresh_token=…&type=recovery   (implicit flow)
 *   creativehub://?code=…                                                       (PKCE flow)
 *   creativehub://…#error=access_denied&error_code=otp_expired&error_description=…
 */
export type AuthLink =
  | { kind: 'tokens'; accessToken: string; refreshToken: string; type: string | null }
  | { kind: 'code'; code: string; type: string | null }
  | { kind: 'error'; code: string; description: string }
  | null;

export function parseAuthLink(url: string): AuthLink {
  const p: Record<string, string> = {};
  const hashAt = url.indexOf('#');
  const beforeHash = hashAt >= 0 ? url.slice(0, hashAt) : url;
  const hash = hashAt >= 0 ? url.slice(hashAt + 1) : '';
  const query = beforeHash.includes('?') ? beforeHash.slice(beforeHash.indexOf('?') + 1) : '';
  for (const part of [query, hash]) new URLSearchParams(part).forEach((v, k) => (p[k] = v));

  if (p.error || p.error_code) return { kind: 'error', code: p.error_code || p.error, description: p.error_description ?? '' };
  if (p.access_token && p.refresh_token) return { kind: 'tokens', accessToken: p.access_token, refreshToken: p.refresh_token, type: p.type ?? null };
  if (p.code) return { kind: 'code', code: p.code, type: p.type ?? null };
  return null;
}
