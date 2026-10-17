// Sends each new `notifications` row as a phone push (Expo push API), in the user's language.
// Hook it up in Supabase: Database → Webhooks → on INSERT into public.notifications →
// this function, with header x-cron-secret: $CRON_SECRET (see SETUP.md).
// Deploy with: supabase functions deploy send-push --no-verify-jwt
import { admin, json } from '../_shared/supabase.ts';
import { STRINGS } from '../_shared/notif-strings.ts';

type Row = { id: string; user_id: string; type: string; params: Record<string, unknown>; data: Record<string, unknown> };

function fill(s: string, params: Record<string, unknown>) {
  return s.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    const v = params[k];
    if (v === undefined || v === null) return '';
    if (['amount', 'price', 'refund'].includes(k)) {
      const n = Number(v);
      return Number.isInteger(n) ? `$${n.toLocaleString('en-US')}` : `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return String(v);
  });
}

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return json({ error: 'FORBIDDEN' }, 403);
  const payload = await req.json().catch(() => null);
  const n: Row | undefined = payload?.record;
  if (!n?.user_id) return json({ skipped: true });

  const db = admin();
  const [{ data: profile }, { data: tokens }] = await Promise.all([
    db.from('profiles').select('locale').eq('id', n.user_id).single(),
    db.from('push_tokens').select('token').eq('user_id', n.user_id),
  ]);
  if (!tokens?.length) return json({ sent: 0 });
  const lang = profile?.locale === 'ar' ? 'ar' : 'en';
  const s = STRINGS[lang][n.type] ?? STRINGS.en[n.type];
  if (!s) return json({ skipped: 'unknown type' });

  const messages = tokens.map((t) => ({
    to: t.token,
    title: fill(s.title, n.params ?? {}),
    body: fill(s.body, n.params ?? {}),
    sound: 'default',
    data: { route: n.data?.route ?? '/notifications', type: n.type, notificationId: n.id },
  }));
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(messages),
  });
  const out = await res.json().catch(() => ({}));
  // Remove tokens Expo says are dead.
  const dead = ((out?.data ?? []) as { status: string; details?: { error?: string } }[])
    .map((r, i) => (r.status === 'error' && r.details?.error === 'DeviceNotRegistered' ? tokens[i].token : null))
    .filter(Boolean);
  if (dead.length) await db.from('push_tokens').delete().in('token', dead as string[]);
  return json({ sent: messages.length, removed: dead.length });
});
