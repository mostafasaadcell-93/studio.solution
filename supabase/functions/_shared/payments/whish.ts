// Whish Pay provider. SKELETON — finish it with the API documentation Whish gives you with your
// merchant account (PROMPTS.md Step 13). Everything Whish-specific stays in this file.
//
// Secrets (set with `supabase secrets set ...`):
//   WHISH_API_URL       base URL of the Whish merchant API (sandbox first)
//   WHISH_CHANNEL       your channel / merchant id
//   WHISH_SECRET        your API secret
//   WHISH_WEBSITE_URL   the website URL registered with Whish
//
// Before writing code, confirm with Whish (docs/PAYMENTS.md §2): USD collection, hosted checkout
// for mobile, callback format + how to verify it, status endpoint, refund/payout APIs.
import type { PaymentProvider, ProviderStatus } from './provider.ts';

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`WHISH_NOT_CONFIGURED: missing ${name}`);
  return v;
}

async function call(path: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(`${env('WHISH_API_URL')}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      // TODO(whish): replace with the auth headers from the Whish docs (e.g. channel + secret).
      channel: env('WHISH_CHANNEL'),
      secret: env('WHISH_SECRET'),
      websiteurl: env('WHISH_WEBSITE_URL'),
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`WHISH_HTTP_${res.status}`);
  return json;
}

export const whish: PaymentProvider = {
  name: 'whish',

  async createPayment(input) {
    // TODO(whish): endpoint + field names from the docs. Amount must be USD (see §2 questions).
    const r = await call('/payment/whish', {
      amount: input.amountUsd,
      currency: 'USD',
      invoice: input.description,
      externalId: input.paymentId,
      successCallbackUrl: input.callbackUrl,
      failureCallbackUrl: input.callbackUrl,
      successRedirectUrl: input.successUrl,
      failureRedirectUrl: input.failureUrl,
    });
    const redirectUrl = String((r.data as Record<string, unknown> | undefined)?.collectUrl ?? '');
    if (!redirectUrl) throw new Error('WHISH_NO_REDIRECT');
    // If Whish returns its own id, use it; otherwise our payment id is the reference.
    return { redirectUrl, providerRef: input.paymentId };
  },

  async getStatus(providerRef): Promise<ProviderStatus> {
    // TODO(whish): status endpoint + mapping from the docs.
    const r = await call('/payment/collect/status', { currency: 'USD', externalId: providerRef });
    const s = String((r.data as Record<string, unknown> | undefined)?.collectStatus ?? '').toLowerCase();
    if (s === 'success' || s === 'succeeded' || s === 'paid') return 'succeeded';
    if (s === 'failed' || s === 'rejected' || s === 'cancelled') return 'failed';
    if (s === 'expired') return 'expired';
    return 'pending';
  },

  async parseCallback(req) {
    // TODO(whish): verify the callback as the docs describe (signature/secret). We ALWAYS
    // re-check the status with getStatus() before settling, so a forged callback can't pay.
    const url = new URL(req.url);
    const ref = url.searchParams.get('externalId') ?? (await req.clone().json().catch(() => ({})))?.externalId;
    return ref ? { providerRef: String(ref) } : null;
  },
};
