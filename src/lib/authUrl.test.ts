import { describe, expect, it } from 'vitest';

import { parseAuthLink } from './authUrl';

describe('parseAuthLink', () => {
  it('reads recovery tokens from the fragment', () => {
    expect(parseAuthLink('creativehub://reset-password#access_token=a.b.c&expires_in=3600&refresh_token=r1&token_type=bearer&type=recovery')).toEqual({
      kind: 'tokens', accessToken: 'a.b.c', refreshToken: 'r1', type: 'recovery',
    });
  });
  it('works with Expo Go URLs', () => {
    expect(parseAuthLink('exp://192.168.1.5:8081/--/reset-password#access_token=x&refresh_token=y&type=recovery')?.kind).toBe('tokens');
  });
  it('reads a PKCE code', () => {
    expect(parseAuthLink('creativehub://?code=abc123')).toEqual({ kind: 'code', code: 'abc123', type: null });
  });
  it('reads errors (expired link)', () => {
    expect(parseAuthLink('creativehub://reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')).toEqual({
      kind: 'error', code: 'otp_expired', description: 'Email link is invalid or has expired',
    });
  });
  it('ignores normal links', () => {
    expect(parseAuthLink('creativehub://payment-return?paymentId=1')).toBeNull();
    expect(parseAuthLink('creativehub://booking/123')).toBeNull();
  });
});
