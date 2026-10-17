// Whish Pay provider (hosted "collect" checkout). Everything Whish-specific stays in this file.
//
// Built from the API shape used by public Whish Pay integrations (see docs/PAYMENTS.md §2b).
// Whish gives each merchant the exact docs + sandbox credentials: compare them with the
// CHECK(whish) notes below before going live.
//
// Secrets (set with `npx supabase secrets set ...`):
//   WHISH_API_URL       sandbox:    https://lb.sandbox.whish.money/itel-service/api
//                       production: https://whish.money/itel-service/api
//   WHISH_CHANNEL       channel id Whish gives you
//   WHISH_SECRET        API secret Whish gives you
//   WHISH_WEBSITE_URL   the website URL registered with Whish
//
// Sandbox test payer (public test data): phone 96170902894, OTP 111111 → success, any other OTP → failure.
import type { PaymentProvider, ProviderStatus } from './provider.ts';

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`WHISH_NOT_CONFIGURED: missing ${name}`);
  return v;
}

type Envelope = { status?: boolean; code?: string | null; dialog?: { title?: string; message?: string } | null; data?: Record<string, unknown> | null };

/**
 * Every Whish call is a POST with the merchant headers. Whish answers HTTP 200 with
 * `{ status: true, data }` on success and `{ status: false, dialog: { message } }` on errors.
 */
async function call(path: string, body: unknown): Promise<Record<string, unknown>> {
  const base = env('WHISH_API_URL').replace(/\/+$/, '');
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      channel: env('WHISH_CHANNEL'),
      secret: env('WHISH_SECRET'),
      websiteUrl: env('WHISH_WEBSITE_URL'),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`WHISH_HTTP_${res.status}`);
  const json = (await res.json().catch(() => ({}))) as Envelope;
  if (!json.status) {
    // Never log the secret; the dialog message is safe to log.
    throw new Error(`WHISH_ERROR: ${json.dialog?.message ?? json.code ?? 'unknown'}`);
  }
  return json.data ?? {};
}

/** Whish wants a whole-number externalId. We use payments.external_no (a bigint sequence). */
function externalId(ref: string): number {
  const n = Number(ref);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('WHISH_BAD_REFERENCE');
  return n;
}

/** CHECK(whish): confirm the full list of collectStatus values with Whish. */
export function mapStatus(raw: unknown): ProviderStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (['success', 'succeeded', 'paid', 'completed'].includes(s)) return 'succeeded';
  if (['failed', 'failure', 'rejected', 'cancelled', 'canceled', 'declined'].includes(s)) return 'failed';
  if (['expired', 'timeout'].includes(s)) return 'expired';
  return 'pending';
}

export const whish: PaymentProvider = {
  name: 'whish',

  async createPayment(input) {
    if (!input.externalNo) throw new Error('WHISH_BAD_REFERENCE');
    const ref = String(input.externalNo);
    const data = await call('/payment/whish', {
      amount: Number(input.amountUsd), // USD, 2 decimals
      currency: 'USD',
      invoice: input.description,
      externalId: externalId(ref),
      // Whish calls these server-to-server. We add ?ref= ourselves so we never depend on
      // what Whish appends, and we ALWAYS re-check the status before settling.
      successCallbackUrl: withRef(input.callbackUrl, ref, 'success'),
      failureCallbackUrl: withRef(input.callbackUrl, ref, 'failure'),
      successRedirectUrl: input.successUrl,
      failureRedirectUrl: input.failureUrl,
    });
    const redirectUrl = String(data.collectUrl ?? '');
    if (!/^https:\/\//.test(redirectUrl)) throw new Error('WHISH_NO_REDIRECT');
    return { redirectUrl, providerRef: ref };
  },

  async getStatus(providerRef): Promise<ProviderStatus> {
    const data = await call('/payment/collect/status', { currency: 'USD', externalId: externalId(providerRef) });
    return mapStatus(data.collectStatus);
  },

  async parseCallback(req) {
    // Callbacks are NOT trusted (no signature in the public API): this only extracts which
    // payment to re-check. A forged callback can at most trigger a status check.
    const url = new URL(req.url);
    let ref = url.searchParams.get('ref') ?? url.searchParams.get('externalId');
    if (!ref && req.method === 'POST') {
      const body = (await req.clone().json().catch(() => ({}))) as Record<string, unknown>;
      ref = body.externalId != null ? String(body.externalId) : null;
    }
    if (!ref || !/^\d{1,15}$/.test(ref)) return null;
    return { providerRef: ref };
  },
};

function withRef(url: string, ref: string, outcome: 'success' | 'failure') {
  const u = new URL(url);
  u.searchParams.set('ref', ref);
  u.searchParams.set('outcome', outcome);
  return u.toString();
}
