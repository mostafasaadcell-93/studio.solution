// Whish callback. Never trusts the callback body: re-checks the status with Whish, then
// settles in the database (settle_payment is idempotent, so retries are safe).
// Deploy with: supabase functions deploy payments-webhook --no-verify-jwt
import { getProvider } from '../_shared/payments/provider.ts';
import { admin, json } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  try {
    const provider = await getProvider();
    const cb = await provider.parseCallback(req);
    if (!cb) return json({ error: 'BAD_CALLBACK' }, 400);
    const db = admin();
    const { data: pay } = await db.from('payments').select('id,status').eq('provider_ref', cb.providerRef).maybeSingle();
    if (!pay) return json({ error: 'UNKNOWN_PAYMENT' }, 404);
    if (pay.status !== 'pending') return json({ ok: true, already: true });

    const status = await provider.getStatus(cb.providerRef);
    if (status === 'succeeded') await db.rpc('settle_payment', { p_payment_id: pay.id, p_provider_ref: cb.providerRef });
    else if (status === 'failed' || status === 'expired') await db.rpc('fail_payment', { p_payment_id: pay.id, p_status: status });
    console.log(JSON.stringify({ fn: 'payments-webhook', paymentId: pay.id, status }));
    return json({ ok: true, status });
  } catch (e) {
    console.error(JSON.stringify({ fn: 'payments-webhook', error: String(e) }));
    return json({ error: 'WEBHOOK_FAILED' }, 500);
  }
});
