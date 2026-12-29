// Run: deno test --allow-env supabase/functions/_shared/payments/whish.test.ts
// Checks the exact requests we send to Whish with a fake fetch (no network).
import { deepStrictEqual as assertEquals, rejects } from 'node:assert/strict';

import { mapStatus, whish } from './whish.ts';

type Seen = { url: string; headers: Record<string, string>; body: Record<string, unknown> };

function fakeFetch(reply: unknown, seen: Seen[]) {
  globalThis.fetch = ((input: string | URL, init?: RequestInit) => {
    seen.push({
      url: String(input),
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: JSON.parse(String(init?.body ?? '{}')),
    });
    return Promise.resolve(new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } }));
  }) as typeof fetch;
}

Deno.env.set('WHISH_API_URL', 'https://lb.sandbox.whish.money/itel-service/api/');
Deno.env.set('WHISH_CHANNEL', 'chan-1');
Deno.env.set('WHISH_SECRET', 'sec-1');
Deno.env.set('WHISH_WEBSITE_URL', 'https://clienttalentlink.app');

Deno.test('createPayment sends the collect request and returns the checkout URL', async () => {
  const seen: Seen[] = [];
  fakeFetch({ status: true, data: { collectUrl: 'https://whish.money/pay/abc' } }, seen);
  const out = await whish.createPayment({
    paymentId: '00000000-0000-0000-0000-000000000001',
    externalNo: 100042,
    amountUsd: '270.00',
    description: 'ClientTalentLink deposit CH-1001',
    successUrl: 'https://x.supabase.co/functions/v1/payments-return?to=creativehub%3A%2F%2Fpayment-return',
    failureUrl: 'https://x.supabase.co/functions/v1/payments-return?to=creativehub%3A%2F%2Fpayment-return',
    callbackUrl: 'https://x.supabase.co/functions/v1/payments-webhook',
  });
  assertEquals(out, { redirectUrl: 'https://whish.money/pay/abc', providerRef: '100042' });
  assertEquals(seen[0].url, 'https://lb.sandbox.whish.money/itel-service/api/payment/whish');
  assertEquals(seen[0].headers.channel, 'chan-1');
  assertEquals(seen[0].headers.secret, 'sec-1');
  assertEquals(seen[0].headers.websiteurl, 'https://clienttalentlink.app');
  assertEquals(seen[0].body.amount, 270);
  assertEquals(seen[0].body.currency, 'USD');
  assertEquals(seen[0].body.externalId, 100042);
  assertEquals(seen[0].body.successCallbackUrl, 'https://x.supabase.co/functions/v1/payments-webhook?ref=100042&outcome=success');
  assertEquals(seen[0].body.failureCallbackUrl, 'https://x.supabase.co/functions/v1/payments-webhook?ref=100042&outcome=failure');
});

Deno.test('Whish error envelope becomes an error', async () => {
  fakeFetch({ status: false, dialog: { message: 'Invalid channel' } }, []);
  await rejects(() => whish.getStatus('100042'), /Invalid channel/);
});

Deno.test('getStatus maps collectStatus', async () => {
  const seen: Seen[] = [];
  fakeFetch({ status: true, data: { collectStatus: 'success', payerPhoneNumber: '96170902894' } }, seen);
  assertEquals(await whish.getStatus('100042'), 'succeeded');
  assertEquals(seen[0].url.endsWith('/payment/collect/status'), true);
  assertEquals(seen[0].body, { currency: 'USD', externalId: 100042 });
  assertEquals(mapStatus('failed'), 'failed');
  assertEquals(mapStatus('PENDING'), 'pending');
  assertEquals(mapStatus(undefined), 'pending');
});

Deno.test('parseCallback reads our ?ref= and rejects junk', async () => {
  assertEquals(await whish.parseCallback(new Request('https://x/functions/v1/payments-webhook?ref=100042&outcome=success')), { providerRef: '100042' });
  assertEquals(await whish.parseCallback(new Request('https://x/functions/v1/payments-webhook?externalId=7')), { providerRef: '7' });
  assertEquals(await whish.parseCallback(new Request('https://x/functions/v1/payments-webhook?ref=1;drop')), null);
  assertEquals(await whish.parseCallback(new Request('https://x/functions/v1/payments-webhook')), null);
});
