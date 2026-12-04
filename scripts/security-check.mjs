// Security check: logs in as real demo users and tries to break the rules through the same
// public API the app uses (anon key + user JWT). Every attack must be refused.
//
// Run against a TEST project only (it creates a booking): needs demo data (npm run seed:demo)
// and test payments on (payment_provider = mock, allow_mock_payments = true).
//   node scripts/security-check.mjs
// Reads EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY from .env (no service key needed).
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const URL_ = process.env.SUPABASE_URL ?? env.EXPO_PUBLIC_SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY ?? env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const PW = 'demo-pass-123';

let pass = 0;
const fails = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else fails.push(`${name}${detail !== undefined ? ` → ${JSON.stringify(detail).slice(0, 200)}` : ''}`);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`);
}

async function api(token, method, path, body, extraHeaders = {}) {
  const res = await fetch(`${URL_}${path}`, {
    method,
    headers: { apikey: ANON, authorization: `Bearer ${token ?? ANON}`, 'content-type': 'application/json', prefer: 'return=representation', ...extraHeaders },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}
const rest = (tok, method, path, body, h) => api(tok, method, `/rest/v1/${path}`, body, h);
const rpc = (tok, fn, args = {}) => api(tok, 'POST', `/rest/v1/rpc/${fn}`, args);
const refused = (r) => r.status >= 400 || (Array.isArray(r.data) && r.data.length === 0) || r.data?.ok === false;
const rows = (r) => (Array.isArray(r.data) ? r.data.length : -1);

async function login(email) {
  const r = await api(null, 'POST', '/auth/v1/token?grant_type=password', { email, password: PW });
  if (!r.data?.access_token) throw new Error(`login failed for ${email}: ${JSON.stringify(r.data)}`);
  return { token: r.data.access_token, id: r.data.user.id };
}

const c1 = await login('client1@demo.creativehub.app');
const c2 = await login('client2@demo.creativehub.app');
const k1 = await login('creative1@demo.creativehub.app');
const k2 = await login('creative2@demo.creativehub.app');

// ---------- setup: client1 books creative1 and pays the deposit (test payment) ----------
const cat = (await rest(k1.token, 'GET', `creative_categories?creative_id=eq.${k1.id}&select=category_id&limit=1`)).data[0].category_id;
const day = new Date(Date.now() + 40 * 86400e3).toISOString().slice(0, 10);
const ref = (await rest(c1.token, 'GET', 'cities?select=id,governorate_id&limit=1')).data[0];
const ev = (await rest(c1.token, 'GET', `event_types?select=id&limit=1`)).data[0].id;
const req = await rpc(c1.token, 'create_quote_request', {
  p_creative_id: k1.id, p_category_id: cat, p_job_date: day, p_event_type_id: ev, p_start_time: '16:00', p_hours: 4,
  p_governorate_id: ref.governorate_id, p_city_id: ref.id, p_project_type_id: null, p_deliverables: null,
  p_package_id: null, p_budget_min: null, p_budget_max: null, p_question_ids: [],
});
const requestId = req.data?.request_id ?? req.data?.id ?? req.data;
if (req.status >= 400) throw new Error(`setup: create_quote_request failed ${JSON.stringify(req.data)}`);
const quote = await rpc(k1.token, 'send_quote', { p_request_id: requestId, p_price: 500, p_answers: {}, p_included: ['Edited photos'], p_delivery_days: 7, p_note: '', p_valid_hours: 48 });
const quoteId = quote.data?.quote_id ?? quote.data?.id ?? quote.data;
if (quote.status >= 400) throw new Error(`setup: send_quote failed ${JSON.stringify(quote.data)}`);

// Before the deposit nobody sees contact details
check('before deposit: client1 cannot read creative1 phone', rows(await rest(c1.token, 'GET', `private_contacts?user_id=eq.${k1.id}`)) === 0);

// client2 tries to pay / steal client1's quote
check('client2 cannot start payment on client1 quote', refused(await rpc(c2.token, 'start_payment', { p_quote_id: quoteId, p_booking_id: null })));
const start = await rpc(c1.token, 'start_payment', { p_quote_id: quoteId, p_booking_id: null });
const { payment_id: paymentId, booking_id: bookingId } = start.data ?? {};
if (!paymentId) throw new Error(`setup: start_payment failed ${JSON.stringify(start.data)}`);
check('client2 cannot mock-pay client1 payment', refused(await rpc(c2.token, 'mock_pay', { p_payment_id: paymentId, p_succeed: true })));
check('server set the deposit amount (30% of 500)', Number(start.data.amount) === 150, start.data);
await rpc(c1.token, 'mock_pay', { p_payment_id: paymentId, p_succeed: true });

// After the deposit the two parties (only) see each other
check('after deposit: client1 reads creative1 phone', rows(await rest(c1.token, 'GET', `private_contacts?user_id=eq.${k1.id}`)) === 1);
check('after deposit: creative1 reads client1 phone', rows(await rest(k1.token, 'GET', `private_contacts?user_id=eq.${c1.id}`)) === 1);

// ---------- cross-user reads ----------
for (const [table, filter] of [
  ['bookings', `id=eq.${bookingId}`], ['quotes', `id=eq.${quoteId}`], ['quote_requests', `id=eq.${requestId}`],
  ['payments', `booking_id=eq.${bookingId}`], ['messages', `booking_id=eq.${bookingId}`], ['booking_events', `booking_id=eq.${bookingId}`],
  ['private_contacts', `user_id=eq.${c1.id}`], ['private_contacts', `user_id=eq.${k1.id}`], ['notifications', `user_id=eq.${k1.id}`],
  ['ledger_entries', `booking_id=eq.${bookingId}`], ['profiles', `id=eq.${c1.id}`], ['verification_documents', `creative_id=eq.${k1.id}`],
  ['audit_log', 'limit=5'], ['moderation_flags', 'limit=5'], ['payout_requests', 'limit=5'], ['refunds', 'limit=5'], ['push_tokens', 'limit=5'],
]) {
  check(`client2 cannot read ${table} (${filter.split('=')[0]})`, rows(await rest(c2.token, 'GET', `${table}?${filter}`)) === 0);
  check(`creative2 cannot read ${table} (${filter.split('=')[0]})`, rows(await rest(k2.token, 'GET', `${table}?${filter}`)) === 0);
}
for (const t of ['bookings', 'payments', 'private_contacts', 'profiles', 'messages', 'ledger_entries', 'notifications', 'platform_settings']) {
  const r = await rest(null, 'GET', `${t}?limit=1`);
  check(`logged-out visitor cannot read ${t}`, refused(r) || rows(r) === 0, r.data);
}
check('payments hidden from creative (client side only)', rows(await rest(k1.token, 'GET', `payments?booking_id=eq.${bookingId}`)) === 0);

// ---------- self-promotion ----------
await rest(c2.token, 'PATCH', `profiles?id=eq.${c2.id}`, { is_admin: true });
await rest(c2.token, 'PATCH', `profiles?id=eq.${c2.id}`, { role: 'creative' });
await rest(c2.token, 'PATCH', `profiles?id=eq.${c2.id}`, { status: 'active', strikes: 0 });
const me = (await rest(c2.token, 'GET', `profiles?id=eq.${c2.id}&select=is_admin,role`)).data[0];
check('client cannot make itself admin', me.is_admin === false, me);
check('client cannot switch role', me.role === 'client', me);
const before = (await rest(k2.token, 'GET', `creative_profiles?user_id=eq.${k2.id}&select=rating_avg,rating_count,jobs_done,median_reply_minutes,verification_status`)).data[0];
for (const patch of [{ rating_avg: 5, rating_count: 500 }, { jobs_done: 999 }, { median_reply_minutes: 1 }, { verification_status: 'approved', starting_price_usd: 1 }]) {
  await rest(k2.token, 'PATCH', `creative_profiles?user_id=eq.${k2.id}`, patch);
}
const after = (await rest(k2.token, 'GET', `creative_profiles?user_id=eq.${k2.id}&select=rating_avg,rating_count,jobs_done,median_reply_minutes,verification_status`)).data[0];
check('creative cannot edit own rating/jobs/reply time/verification', JSON.stringify(before) === JSON.stringify(after), { before, after });
check('creative cannot edit another creative', refused(await rest(k2.token, 'PATCH', `creative_profiles?user_id=eq.${k1.id}`, { headline: 'hacked' })));

// ---------- direct writes to money & booking tables ----------
check('cannot write ledger entries', refused(await rest(c2.token, 'POST', 'ledger_entries', { txn_id: crypto.randomUUID(), account: 'creative_available', user_id: k2.id, amount_usd: 1000, entry_type: 'x' })));
check('cannot insert a succeeded payment', refused(await rest(c1.token, 'POST', 'payments', { booking_id: bookingId, kind: 'balance', amount_usd: 350, provider: 'mock', status: 'succeeded' })));
check('cannot mark a payment succeeded', refused(await rest(c1.token, 'PATCH', `payments?booking_id=eq.${bookingId}`, { status: 'succeeded' })));
check('cannot change booking status directly', refused(await rest(c1.token, 'PATCH', `bookings?id=eq.${bookingId}`, { status: 'completed' })));
check('cannot change booking price directly', refused(await rest(k1.token, 'PATCH', `bookings?id=eq.${bookingId}`, { price_usd: 5000 })));
check('cannot delete a booking', refused(await rest(c1.token, 'DELETE', `bookings?id=eq.${bookingId}`)));
check('cannot create a booking directly', refused(await rest(c1.token, 'POST', 'bookings', { client_id: c1.id, creative_id: k1.id, status: 'completed' })));
check('cannot insert a review directly', refused(await rest(c1.token, 'POST', 'reviews', { booking_id: bookingId, client_id: c1.id, creative_id: k1.id, rating: 1 })));
check('cannot send notifications', refused(await rest(c2.token, 'POST', 'notifications', { user_id: c1.id, type: 'x', title_key: 'x', body_key: 'x' })));
check('cannot change platform settings', refused(await rest(c2.token, 'PATCH', 'platform_settings?key=eq.commission_rate', { value: 0 })));
check('cannot add a favorite for someone else', refused(await rest(c2.token, 'POST', 'favorites', { client_id: c1.id, creative_id: k1.id })));

// ---------- chat ----------
check('outsider cannot post in a chat', refused(await rest(c2.token, 'POST', 'messages', { booking_id: bookingId, sender_id: c2.id, kind: 'text', body: 'hi' })));
check('cannot post as someone else', refused(await rest(c1.token, 'POST', 'messages', { booking_id: bookingId, sender_id: k1.id, kind: 'text', body: 'fake' })));
check('cannot post fake system messages', refused(await rest(c1.token, 'POST', 'messages', { booking_id: bookingId, sender_id: c1.id, kind: 'system', system_key: 'deposit_paid', body: '' })));
check('party can chat (control)', !refused(await rest(c1.token, 'POST', 'messages', { booking_id: bookingId, sender_id: c1.id, kind: 'text', body: 'See you then!' })));

// ---------- functions that change state ----------
check('client2 cannot cancel client1 booking', refused(await rpc(c2.token, 'cancel_booking', { p_booking: bookingId, p_reason: 'x' })));
check('client2 cannot confirm client1 booking', refused(await rpc(c2.token, 'confirm_booking', { p_booking: bookingId })));
check('client2 cannot open a dispute on it', refused(await rpc(c2.token, 'open_dispute', { p_booking: bookingId, p_reason: 'no_show', p_description: 'x' })));
check('cannot review an unfinished booking', refused(await rpc(c1.token, 'leave_review', { p_booking: bookingId, p_rating: 5, p_tags: [], p_body: '' })));
check('creative cannot confirm the job for the client', refused(await rpc(k1.token, 'confirm_booking', { p_booking: bookingId })));
check('client cannot request a payout', refused(await rpc(c1.token, 'request_payout', { p_amount: 20 })));
check('creative cannot withdraw held money', refused(await rpc(k1.token, 'request_payout', { p_amount: 100 })));
check('creative cannot withdraw a negative amount', refused(await rpc(k1.token, 'request_payout', { p_amount: -50 })));
check('negative quote price refused', refused(await rpc(k2.token, 'send_quote', { p_request_id: requestId, p_price: -10, p_answers: {}, p_included: [], p_delivery_days: 1, p_note: '', p_valid_hours: 24 })));
check('other creative cannot quote this request', refused(await rpc(k2.token, 'send_quote', { p_request_id: requestId, p_price: 100, p_answers: {}, p_included: [], p_delivery_days: 1, p_note: '', p_valid_hours: 24 })));
check('escrow amount of a booking not exposed', refused(await rpc(c2.token, 'escrow_held', { p_booking: bookingId })));
check('client stats not exposed to strangers', refused(await rpc(k2.token, 'client_summary', { p_client: c1.id })));

// ---------- admin-only ----------
for (const [fn, args] of [
  ['admin_overview', { p_month: null }], ['admin_revenue_monthly', {}], ['admin_booking_money', { p_booking: bookingId }],
  ['admin_cancel_booking', { p_booking: bookingId, p_client_refund: 0, p_note: 'x' }], ['admin_force_complete', { p_booking: bookingId, p_note: 'x' }],
  ['set_user_status', { p_user: c1.id, p_status: 'banned', p_note: 'x' }], ['update_setting', { p_key: 'commission_rate', p_value: 0 }],
  ['review_creative', { p_creative: k2.id, p_approve: true, p_reason: null }], ['dev_shift_booking', { p_booking: bookingId, p_days: 60 }],
  ['dev_run_jobs', {}], ['admin_add_strike', { p_user: c1.id, p_note: 'x' }], ['mark_payout_sent', { p_id: crypto.randomUUID(), p_reference: 'x' }], ['mark_refund_sent', { p_id: crypto.randomUUID(), p_reference: 'x' }],
]) {
  check(`non-admin cannot call ${fn}`, refused(await rpc(k1.token, fn, args)));
}
for (const [fn, args] of [
  ['settle_payment', { p_payment_id: paymentId, p_provider_ref: 'x' }], ['_settle_payment', { p_payment_id: paymentId, p_provider_ref: 'x' }],
  ['ledger_post', { p_booking: bookingId, p_type: 'x', p_entries: [] }], ['notify', { p_user: c1.id, p_type: 'x', p_params: {}, p_data: {} }],
  ['job_auto_confirm', {}], ['record_contact_violation', { p_user: c1.id, p_source: 'x', p_excerpt: 'x', p_rule: 'x' }],
  ['audit', { p_action: 'x', p_entity: 'x', p_entity_id: 'x', p_data: {} }],
]) {
  check(`internal ${fn} not callable`, refused(await rpc(c1.token, fn, args)));
}

// ---------- contact filter can't be bypassed by writing tables directly ----------
const bio0 = (await rest(k2.token, 'GET', `creative_profiles?user_id=eq.${k2.id}&select=bio`)).data[0].bio;
await rest(k2.token, 'PATCH', `creative_profiles?user_id=eq.${k2.id}`, { bio: 'Call me on 71 234 567 for discounts' });
const bio1 = (await rest(k2.token, 'GET', `creative_profiles?user_id=eq.${k2.id}&select=bio`)).data[0].bio;
check('phone in bio not stored (direct write)', bio1 === bio0, bio1);
const pk = await rest(k2.token, 'POST', 'packages', { creative_id: k2.id, category_id: 'photographer', title: 'Promo', description: 'DM me on instagram @fakeshop', price_usd: 100 });
check('handle in package text not stored', refused(pk) || !JSON.stringify(pk.data).includes('instagram'), pk.data);
const pf = await rest(k2.token, 'GET', `portfolio_items?creative_id=eq.${k2.id}&select=id,caption&limit=1`);
if (rows(pf) === 1) {
  await rest(k2.token, 'PATCH', `portfolio_items?id=eq.${pf.data[0].id}`, { caption: 'whatsapp 03 123 456' });
  const cap = (await rest(k2.token, 'GET', `portfolio_items?id=eq.${pf.data[0].id}&select=caption`)).data[0].caption;
  check('phone in portfolio caption not stored', !/123/.test(cap), cap);
}
const flags = await rest(k2.token, 'GET', `moderation_flags?user_id=eq.${k2.id}&select=id`);
check('bypass attempts were recorded as flags', rows(flags) >= 2, flags.data);

// ---------- verification documents are kept once approved ----------
const docs = await rest(k1.token, 'GET', `verification_documents?creative_id=eq.${k1.id}&select=id`);
if (rows(docs) > 0) {
  await rest(k1.token, 'DELETE', `verification_documents?creative_id=eq.${k1.id}`);
  check('approved creative cannot delete ID documents', rows(await rest(k1.token, 'GET', `verification_documents?creative_id=eq.${k1.id}&select=id`)) === rows(docs));
}

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) {
  console.log('\nFAILED:\n- ' + fails.join('\n- '));
  process.exit(1);
}
