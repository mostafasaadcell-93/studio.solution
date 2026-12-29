// Creates the hosted Whish checkout for a payment row created by start_payment().
// The app sends { paymentId, returnUrl }; amounts come from the database, never from the app.
import { z } from 'npm:zod@3';

import { getProvider } from '../_shared/payments/provider.ts';
import { bounceUrl, isAllowedReturnUrl } from '../_shared/returnUrl.ts';
import { admin, caller, cors, json } from '../_shared/supabase.ts';

const Body = z.object({ paymentId: z.string().uuid(), returnUrl: z.string().min(5).max(500) });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const uid = await caller(req);
    if (!uid) return json({ error: 'NOT_SIGNED_IN' }, 401);
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return json({ error: 'INVALID_INPUT' }, 400);
    const { paymentId, returnUrl } = parsed.data;
    if (!isAllowedReturnUrl(returnUrl)) return json({ error: 'INVALID_INPUT' }, 400);

    const db = admin();
    const { data: pay } = await db.from('payments').select('*, bookings(client_id, code)').eq('id', paymentId).single();
    if (!pay || pay.bookings.client_id !== uid) return json({ error: 'NOT_FOUND' }, 404);
    if (pay.status !== 'pending' || pay.provider !== 'whish') return json({ error: 'INVALID_STATUS' }, 409);

    const provider = await getProvider();
    const callbackUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/payments-webhook`;
    const { redirectUrl, providerRef } = await provider.createPayment({
      paymentId,
      externalNo: Number(pay.external_no),
      amountUsd: Number(pay.amount_usd).toFixed(2),
      description: `ClientTalentLink ${pay.kind} ${pay.bookings.code}`,
      successUrl: bounceUrl(returnUrl),
      failureUrl: bounceUrl(returnUrl),
      callbackUrl,
    });
    await db.from('payments').update({ provider_ref: providerRef }).eq('id', paymentId);
    console.log(JSON.stringify({ fn: 'payments-create', paymentId, kind: pay.kind }));
    return json({ redirectUrl });
  } catch (e) {
    console.error(JSON.stringify({ fn: 'payments-create', error: String(e) }));
    return json({ error: 'PAYMENT_START_FAILED' }, 500);
  }
});
