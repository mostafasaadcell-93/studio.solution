// Catches lost webhooks: checks Whish payments still pending after 2 minutes.
// Call every 5 minutes (pg_cron + pg_net, see SETUP.md) with header x-cron-secret: $CRON_SECRET.
// Deploy with: supabase functions deploy payments-reconcile --no-verify-jwt
import { getProvider } from '../_shared/payments/provider.ts';
import { admin, json } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return json({ error: 'FORBIDDEN' }, 403);
  const db = admin();
  const provider = await getProvider();
  const since = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data: rows } = await db.from('payments').select('id,provider_ref').eq('status', 'pending').eq('provider', 'whish').lt('created_at', since).limit(50);
  let settled = 0;
  for (const p of rows ?? []) {
    if (!p.provider_ref) continue;
    try {
      const s = await provider.getStatus(p.provider_ref);
      if (s === 'succeeded') {
        await db.rpc('settle_payment', { p_payment_id: p.id, p_provider_ref: p.provider_ref });
        settled++;
      } else if (s === 'failed' || s === 'expired') {
        await db.rpc('fail_payment', { p_payment_id: p.id, p_status: s });
      }
    } catch (e) {
      console.error(JSON.stringify({ fn: 'payments-reconcile', paymentId: p.id, error: String(e) }));
    }
  }
  return json({ checked: rows?.length ?? 0, settled });
});
