-- End-to-end money tests (PRODUCT_SPEC §5–7, PAYMENTS §3–4).
-- Plays an admin, two clients and a creative through every money path and checks each amount.
-- Run locally: bash supabase/tests/run.sh   (needs a fresh database with the shim + migrations)
\set ON_ERROR_STOP 1
set client_min_messages = warning;

-- ---------- helpers ----------
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, false);
  perform set_config('role', 'authenticated', false);
end $$;
create or replace function pg_temp.as_root() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', false);
  perform set_config('request.jwt.claims', '', false);
end $$;
create or replace function pg_temp.eq(actual numeric, expected numeric, label text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then raise exception 'FAIL %: expected %, got %', label, expected, actual; end if;
end $$;
create or replace function pg_temp.eqt(actual text, expected text, label text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then raise exception 'FAIL %: expected %, got %', label, expected, actual; end if;
end $$;
-- Runs p_sql and checks it fails with message p_code.
create or replace function pg_temp.fails(p_sql text, p_code text, label text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FAIL %: expected error %, but it succeeded', label, p_code;
exception when others then
  if sqlerrm not like '%' || p_code || '%' then raise exception 'FAIL %: expected %, got %', label, p_code, sqlerrm; end if;
end $$;
create or replace function pg_temp.bal(p_account text, p_user uuid default null) returns numeric language sql as $$
  select coalesce(sum(amount_usd), 0) from public.ledger_entries
  where account = p_account and (p_user is null or user_id = p_user)
$$;

-- Full flow: request → quote → deposit (→ balance). Returns the booking id.
create or replace function pg_temp.book(p_client uuid, p_creative uuid, p_days int, p_price numeric, p_pay_balance boolean)
returns uuid language plpgsql as $$
declare v_req uuid; v_quote uuid; v_pay jsonb; v_booking uuid;
begin
  perform pg_temp.as_user(p_client);
  v_req := public.create_quote_request(p_creative, 'photographer', public.beirut_today() + p_days, 'wedding', '16:00', 8,
    'north', 'batroun', null, null, null, null, null, array['photo_drone']);
  perform pg_temp.as_user(p_creative);
  v_quote := (public.send_quote(v_req, p_price, '{"photo_drone": true}', array['8 hours of coverage'], 21, 'See you there', 48) ->> 'quote_id')::uuid;
  perform pg_temp.as_user(p_client);
  v_pay := public.start_payment(v_quote, null);
  v_booking := (v_pay ->> 'booking_id')::uuid;
  perform public.mock_pay((v_pay ->> 'payment_id')::uuid, true);
  if p_pay_balance then
    v_pay := public.start_payment(null, v_booking);
    perform public.mock_pay((v_pay ->> 'payment_id')::uuid, true);
  end if;
  perform pg_temp.as_root();
  return v_booking;
end $$;

-- ---------- users ----------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test', '{"role":"client","full_name":"Ada Admin"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'rana@test', '{"role":"client","full_name":"Rana Khoury","phone":"+96171234567"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'sami@test', '{"role":"client","full_name":"Sami Daher","phone":"+96170111222"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'karim@test', '{"role":"creative","full_name":"Karim Haddad","phone":"+96176908330"}');
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-00000000000a';

do $$
declare
  A uuid := '00000000-0000-0000-0000-00000000000a';
  C1 uuid := '00000000-0000-0000-0000-0000000000c1';
  C2 uuid := '00000000-0000-0000-0000-0000000000c2';
  K uuid := '00000000-0000-0000-0000-0000000000f1';
  r jsonb; b public.bookings; v_id uuid; v_req uuid; v_quote uuid; v_pay jsonb; n int; i int;
begin
  -- ===== creative onboarding & verification =====
  perform pg_temp.as_user(K);
  r := public.submit_for_review();
  perform pg_temp.eqt(r ->> 'ok', 'false', 'incomplete profile is refused');
  update public.creative_profiles set headline = 'Wedding & event photographer',
    bio = 'Ten years of weddings across the North. Calm, unposed, golden-hour portraits.',
    base_city_id = 'batroun', service_governorate_ids = array['north', 'mount-lebanon'], travels = true, years_experience = 10
  where user_id = K;
  insert into public.creative_categories (creative_id, category_id) values (K, 'photographer');
  for i in 1..6 loop
    insert into public.portfolio_items (creative_id, storage_path, sort) values (K, K || '/p' || i || '.jpg', i);
  end loop;
  insert into public.packages (creative_id, category_id, title, price_usd, hours) values (K, 'photographer', 'Essential', 900, 6);
  update public.private_contacts set whish_phone_e164 = '+96176908330' where user_id = K;
  insert into public.verification_documents (creative_id, kind, storage_path) values
    (K, 'id_front', K || '/f.jpg'), (K, 'id_back', K || '/b.jpg'), (K, 'selfie', K || '/s.jpg');
  r := public.submit_for_review();
  perform pg_temp.eqt(r ->> 'ok', 'true', 'complete profile submits');
  perform pg_temp.fails('select public.review_creative(''' || K || ''', true)', 'ADMINS_ONLY', 'creative cannot approve self');
  perform pg_temp.as_user(A);
  perform public.review_creative(K, true);
  perform pg_temp.as_root();
  perform pg_temp.eq((select starting_price_usd from public.creative_profiles where user_id = K), 900, 'starting price from package');

  -- ===== protected columns & RLS =====
  perform pg_temp.as_user(C1);
  perform pg_temp.fails('update public.profiles set is_admin = true where id = auth.uid()', 'PROTECTED_FIELD', 'client cannot make self admin');
  perform pg_temp.fails('update public.profiles set strikes = 0 where id = auth.uid()', 'PROTECTED_FIELD', 'client cannot reset strikes');
  perform pg_temp.fails('insert into public.ledger_entries (txn_id, account, amount_usd, entry_type) values (gen_random_uuid(), ''escrow'', 5, ''x'')',
    'row-level security', 'client cannot write ledger');
  perform pg_temp.fails('select public.settle_payment(gen_random_uuid(), ''x'')', 'permission denied', 'client cannot call settle_payment');
  select count(*) into n from public.search_creatives(p_category => 'photographer', p_governorate => 'north');
  perform pg_temp.eq(n, 1, 'approved creative appears in search');
  -- contact details hidden before deposit
  perform pg_temp.eq((select count(*) from public.private_contacts where user_id = K), 0, 'creative phone hidden before deposit');
  perform pg_temp.as_root();

  -- ===== contact filter on a quote note =====
  perform pg_temp.as_user(C1);
  v_req := public.create_quote_request(K, 'photographer', public.beirut_today() + 40, 'wedding', '16:00', 8,
    'north', 'batroun', null, null, null, null, null, '{}');
  perform pg_temp.as_user(K);
  r := public.send_quote(v_req, 1000, '{}', '{}', 21, 'whatsapp me on 71 234 567', 48);
  perform pg_temp.eqt(r ->> 'error', 'CONTACT_INFO_BLOCKED', 'quote note with phone is blocked');
  perform pg_temp.as_root();
  perform pg_temp.eq((select count(*) from public.moderation_flags where user_id = K), 1, 'first violation recorded');
  perform pg_temp.eqt((select action from public.moderation_flags where user_id = K), 'warned', 'first violation is a warning');
  perform pg_temp.eq((select strikes from public.profiles where id = K), 0, 'no strike on first violation');
  -- bypassing the app: bio with an Instagram handle keeps the old bio and adds a strike
  perform pg_temp.as_user(K);
  update public.creative_profiles set bio = 'follow my insta @karim.shots for more' where user_id = K;
  perform pg_temp.as_root();
  perform pg_temp.eqt(left((select bio from public.creative_profiles where user_id = K), 9), 'Ten years', 'blocked bio edit keeps old value');
  perform pg_temp.eq((select strikes from public.profiles where id = K), 1, 'second violation = strike');
  update public.profiles set strikes = 0 where id = K;
  delete from public.moderation_flags where user_id = K;
  perform pg_temp.as_user(C1);
  perform public.cancel_request(v_req);
  perform pg_temp.as_root();

  -- ===== 1. happy path: $1,200, deposit → balance → done → auto-confirm → release =====
  perform pg_temp.as_user(C1);
  v_req := public.create_quote_request(K, 'photographer', public.beirut_today() + 30, 'wedding', '16:00', 8,
    'north', 'batroun', null, null, null, null, null, array['photo_drone']);
  perform pg_temp.as_user(K);
  r := public.send_quote(v_req, 1200, '{"photo_drone": true}', array['8 hours of coverage', '600+ edited photos'], 21, 'Golden-hour session at the old port', 48);
  v_quote := (r ->> 'quote_id')::uuid;
  perform pg_temp.eq((select commission_rate from public.quotes where id = v_quote), 0.10, 'first booking commission 10%');
  perform pg_temp.as_user(C1);
  v_pay := public.start_payment(v_quote, null);
  perform pg_temp.eq((v_pay ->> 'amount')::numeric, 360, 'deposit is 30% = $360');
  -- starting again reuses the same attempt
  perform pg_temp.eqt((public.start_payment(v_quote, null) ->> 'payment_id'), v_pay ->> 'payment_id', 'second start reuses payment');
  perform public.mock_pay((v_pay ->> 'payment_id')::uuid, true);
  select * into b from public.bookings where id = (v_pay ->> 'booking_id')::uuid;
  perform pg_temp.eqt(b.status, 'confirmed', 'deposit confirms booking');
  perform pg_temp.eq(b.balance_usd, 840, 'balance $840');
  perform pg_temp.eq(b.commission_usd, 120, 'commission $120');
  perform pg_temp.eq(b.creative_share_usd, 1080, 'creative share $1,080');
  perform pg_temp.eqt((b.job_date - b.balance_due_date)::text, '3', 'balance due 3 days before');
  perform pg_temp.eq((select count(*) from public.private_contacts where user_id = K), 1, 'creative phone visible after deposit');
  perform pg_temp.eq((select count(*) from public.messages where booking_id = b.id and kind = 'system'), 1, 'system chat message posted');
  insert into public.messages (booking_id, sender_id, body) values (b.id, C1, 'Hi Karim! Mabrouk us :)');
  perform pg_temp.as_user(C2);
  perform pg_temp.eq((select count(*) from public.bookings where id = b.id), 0, 'other client cannot see booking');
  perform pg_temp.eq((select count(*) from public.messages where booking_id = b.id), 0, 'other client cannot read chat');
  perform pg_temp.eq((select count(*) from public.private_contacts where user_id = K), 0, 'other client cannot see phone');
  perform pg_temp.as_root();
  -- webhook arriving twice must not double count
  perform public.settle_payment((v_pay ->> 'payment_id')::uuid, 'dup');
  perform pg_temp.eq(public.escrow_held(b.id), 360, 'duplicate settle ignored');

  perform pg_temp.as_user(C1);
  v_pay := public.start_payment(null, b.id);
  perform pg_temp.eq((v_pay ->> 'amount')::numeric, 840, 'balance payment $840');
  perform public.mock_pay((v_pay ->> 'payment_id')::uuid, true);
  perform pg_temp.as_root();
  perform pg_temp.eqt((select status from public.bookings where id = b.id), 'paid_in_full', 'balance → paid in full');
  perform pg_temp.eq(public.escrow_held(b.id), 1200, 'escrow holds $1,200');
  perform pg_temp.as_user(K);
  perform pg_temp.eq((public.my_wallet() ->> 'held')::numeric, 1080, 'creative sees $1,080 held');
  perform pg_temp.as_root();

  -- time travel: job happened 4 days ago
  perform pg_temp.as_user(A);
  perform public.dev_shift_booking(b.id, 34);
  perform pg_temp.as_root();
  perform pg_temp.eq(public.job_mark_onsite_done(), 1, 'on-site job marked done');
  perform pg_temp.eqt((select status from public.bookings where id = b.id), 'awaiting_confirmation', 'awaiting confirmation');
  perform pg_temp.eq(public.job_auto_confirm(), 1, 'auto-confirm after 72h');
  perform pg_temp.eqt((select status from public.bookings where id = b.id), 'completed', 'completed');
  perform pg_temp.eq(public.escrow_held(b.id), 0, 'escrow emptied');
  perform pg_temp.eq(pg_temp.bal('creative_available', K), 1080, 'creative available $1,080');
  perform pg_temp.eq(pg_temp.bal('platform_revenue'), 120, 'platform revenue $120');

  -- review
  perform pg_temp.as_user(C1);
  r := public.leave_review(b.id, 5, array['punctual', 'creative'], 'Karim was amazing, call him on 71234567');
  perform pg_temp.eqt(r ->> 'error', 'CONTACT_INFO_BLOCKED', 'review with phone blocked');
  r := public.leave_review(b.id, 5, array['punctual', 'creative'], 'Karim was amazing!');
  perform pg_temp.eqt(r ->> 'ok', 'true', 'review saved');
  perform pg_temp.fails('select public.leave_review(''' || b.id || ''', 4)', 'ALREADY_REVIEWED', 'one review per booking');
  perform pg_temp.as_root();
  perform pg_temp.eq((select rating_count from public.creative_profiles where user_id = K), 1, 'rating count updated');

  -- ===== 2. returning client gets 5% =====
  v_id := pg_temp.book(C1, K, 60, 1000, false);
  perform pg_temp.eq((select commission_rate from public.bookings where id = v_id), 0.05, 'returning client commission 5%');
  perform pg_temp.eq((select commission_usd from public.bookings where id = v_id), 50, 'returning commission $50');

  -- ===== 3. double booking: same on-site date is blocked =====
  perform pg_temp.as_user(C2);
  perform pg_temp.fails(format('select public.create_quote_request(%L, ''photographer'', public.beirut_today() + 60, ''wedding'', ''10:00'', 4, ''north'', ''batroun'')', K),
    'DATE_UNAVAILABLE', 'booked date cannot be requested');
  perform pg_temp.as_root();

  -- ===== 4. client cancels ≥ 14 days before (deposit only) — keep 5% fee =====
  perform pg_temp.as_user(C1);
  r := public.cancel_booking(v_id, 'Change of plans');
  perform pg_temp.as_root();
  perform pg_temp.eq((r ->> 'paid')::numeric, 300, 'early cancel: paid 300');
  perform pg_temp.eq((r ->> 'refund')::numeric, 285, 'early cancel: refund 285');
  perform pg_temp.eq((r ->> 'platform')::numeric, 15, 'early cancel: fee 15');
  perform pg_temp.eq(public.escrow_held(v_id), 0, 'early cancel: escrow emptied');
  perform pg_temp.eq((select count(*) from public.availability_blocks where booking_id = v_id), 0, 'early cancel frees the date');

  -- ===== 5. client cancels < 14 days, deposit only: creative keeps deposit minus commission =====
  v_id := pg_temp.book(C2, K, 10, 1000, false);
  perform pg_temp.as_user(C2);
  r := public.preview_cancellation(v_id);
  perform pg_temp.eq((r ->> 'refund')::numeric, 0, 'late cancel preview refund 0');
  r := public.cancel_booking(v_id);
  perform pg_temp.as_root();
  perform pg_temp.eq((r ->> 'creative')::numeric, 270, 'late cancel: creative 270');
  perform pg_temp.eq((r ->> 'platform')::numeric, 30, 'late cancel: platform 30');
  perform pg_temp.eq((r ->> 'refund')::numeric, 0, 'late cancel: refund 0');

  -- ===== 6. client cancels < 14 days, paid in full: balance comes back =====
  v_id := pg_temp.book(C2, K, 8, 1000, true);
  perform pg_temp.as_user(C2);
  r := public.cancel_booking(v_id);
  perform pg_temp.as_root();
  perform pg_temp.eq((r ->> 'refund')::numeric, 700, 'late cancel paid: refund 700');
  perform pg_temp.eq((r ->> 'creative')::numeric, 270, 'late cancel paid: creative 270');
  perform pg_temp.eqt((select reason from public.refunds where booking_id = v_id), 'cancel_by_client', 'refund row created');

  -- ===== 7. creative cancels: 100% refund + strike =====
  v_id := pg_temp.book(C2, K, 20, 800, false);
  perform pg_temp.as_user(K);
  r := public.cancel_booking(v_id, 'Sick');
  perform pg_temp.as_root();
  perform pg_temp.eq((r ->> 'refund')::numeric, 240, 'creative cancel: full refund');
  perform pg_temp.eq((select strikes from public.profiles where id = K), 1, 'creative cancel: strike');
  update public.profiles set strikes = 0 where id = K;

  -- ===== 8. balance not paid by due date → auto-cancel like a late client cancel =====
  v_id := pg_temp.book(C2, K, 5, 1000, false);
  perform pg_temp.as_user(A);
  perform public.dev_shift_booking(v_id, 3); -- due date now yesterday
  perform pg_temp.as_root();
  perform pg_temp.eq(public.job_cancel_unpaid_balances(), 1, 'unpaid balance cancelled');
  perform pg_temp.eqt((select status from public.bookings where id = v_id), 'cancelled_unpaid_balance', 'status unpaid balance');
  perform pg_temp.eq(public.escrow_held(v_id), 0, 'unpaid: escrow emptied');

  -- ===== 9. dispute: admin refunds $400 of $1,000 =====
  v_id := pg_temp.book(C2, K, 12, 1000, true);
  perform pg_temp.as_user(A);
  perform public.dev_shift_booking(v_id, 13);
  perform pg_temp.as_root();
  perform public.job_mark_onsite_done();
  perform pg_temp.as_user(C2);
  perform pg_temp.fails(format('select public.open_dispute(%L, ''late'', ''short'')', v_id), 'check', 'dispute needs a description');
  v_req := public.open_dispute(v_id, 'late', 'The creative arrived two hours late and missed the ceremony.');
  perform pg_temp.as_user(K);
  perform public.respond_dispute(v_req, 'Traffic on the coastal highway, I stayed two extra hours to make up.');
  perform pg_temp.as_root();
  update public.bookings set auto_confirm_at = now() - interval '1 hour' where id = v_id;
  perform pg_temp.eq(public.job_auto_confirm(), 0, 'dispute freezes auto-confirm');
  perform pg_temp.as_user(A);
  r := public.resolve_dispute(v_req, 400, 'Partial refund for lateness');
  perform pg_temp.as_root();
  perform pg_temp.eq((r ->> 'creative')::numeric, 540, 'dispute: creative 540');
  perform pg_temp.eq((r ->> 'platform')::numeric, 60, 'dispute: platform 60');
  perform pg_temp.eq(public.escrow_held(v_id), 0, 'dispute: escrow emptied');

  -- ===== 10. failed and expired deposits =====
  perform pg_temp.as_user(C2);
  v_req := public.create_quote_request(K, 'photographer', public.beirut_today() + 90, 'wedding', '16:00', 8, 'north', 'batroun');
  perform pg_temp.as_user(K);
  v_quote := (public.send_quote(v_req, 500, '{}', '{}', 14, '', 24) ->> 'quote_id')::uuid;
  perform pg_temp.as_user(C2);
  v_pay := public.start_payment(v_quote, null);
  perform public.mock_pay((v_pay ->> 'payment_id')::uuid, false);
  perform pg_temp.as_root();
  perform pg_temp.eqt((select status from public.bookings where id = (v_pay ->> 'booking_id')::uuid), 'expired_unpaid_deposit', 'failed deposit expires booking');
  perform pg_temp.eqt((select status from public.quotes where id = v_quote), 'sent', 'quote still usable after failure');
  perform pg_temp.eq(public.escrow_held((v_pay ->> 'booking_id')::uuid), 0, 'failed deposit moves no money');
  perform pg_temp.as_user(C2);
  v_pay := public.start_payment(v_quote, null);
  perform pg_temp.as_root();
  update public.payments set created_at = now() - interval '2 hours' where id = (v_pay ->> 'payment_id')::uuid;
  perform pg_temp.eq(public.job_expire_unpaid_deposits(), 1, 'abandoned deposit expires after 60 min');
  -- a late success after expiry still confirms (date still free)
  perform public.settle_payment((v_pay ->> 'payment_id')::uuid, 'late');
  perform pg_temp.eqt((select status from public.bookings where id = (v_pay ->> 'booking_id')::uuid), 'confirmed', 'late success still confirms');

  -- ===== 11. payouts =====
  perform pg_temp.as_user(K);
  perform pg_temp.fails('select public.request_payout(10)', 'BELOW_MINIMUM', 'payout minimum $20');
  perform pg_temp.fails('select public.request_payout(999999)', 'INSUFFICIENT_FUNDS', 'cannot withdraw more than available');
  v_id := public.request_payout(500);
  perform pg_temp.fails('select public.request_payout(20)', 'PAYOUT_ALREADY_OPEN', 'one open payout');
  perform pg_temp.as_user(A);
  perform pg_temp.fails(format('select public.mark_payout_sent(%L, '' '')', v_id), 'REFERENCE_REQUIRED', 'payout needs Whish reference');
  perform public.mark_payout_sent(v_id, 'WH-998877');
  perform pg_temp.as_user(K);
  v_id := public.request_payout(100);
  perform pg_temp.as_user(A);
  perform public.reject_payout(v_id, 'Wrong Whish number');
  perform pg_temp.as_root();
  perform pg_temp.eq(pg_temp.bal('payouts_pending', K), 0, 'no pending payouts left');
  perform pg_temp.eq(pg_temp.bal('creative_available', K), 1080 + 270 + 270 + 270 + 540 - 500, 'creative available after payouts');

  -- ===== 12. refunds sent =====
  perform pg_temp.as_user(A);
  for v_id in select id from public.refunds where status = 'pending' loop
    perform public.mark_refund_sent(v_id, 'WH-R-' || left(v_id::text, 6));
  end loop;
  perform pg_temp.as_root();
  perform pg_temp.eq(pg_temp.bal('refunds_payable'), 0, 'all refunds paid out');

  -- ===== global invariants =====
  perform pg_temp.eq((select coalesce(sum(amount_usd), 0) from public.ledger_entries), 0, 'whole ledger sums to zero');
  perform pg_temp.eq((select count(*) from (select txn_id from public.ledger_entries group by txn_id having sum(amount_usd) <> 0) x), 0,
    'every transaction balances');
  perform pg_temp.eq(pg_temp.bal('platform_revenue'), 120 + 15 + 30 + 30 + 30 + 60, 'platform revenue total');
  perform pg_temp.fails('update public.ledger_entries set amount_usd = 1 where id = 1', 'APPEND_ONLY', 'ledger is append-only');

  -- ===== admin overview works =====
  perform pg_temp.as_user(A);
  r := public.admin_overview();
  perform pg_temp.as_root();
  if (r ->> 'revenue')::numeric <> 285 then raise exception 'FAIL admin overview revenue: %', r; end if;

  -- ===== 3 strikes → suspended =====
  perform pg_temp.as_user(K);
  perform public.send_quote(gen_random_uuid(), 100) ; -- not found
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  if sqlerrm not like '%NOT_FOUND%' then raise; end if;
  perform pg_temp.as_root();
end $$;

do $$
declare K uuid := '00000000-0000-0000-0000-0000000000f1'; i int;
begin
  perform pg_temp.as_user(K);
  for i in 1..4 loop
    update public.creative_profiles set headline = 'dm me on instagram ' || i where user_id = K;
  end loop;
  perform pg_temp.as_root();
  perform pg_temp.eqt((select status from public.profiles where id = K), 'suspended', '3 strikes suspends the creative');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
  perform pg_temp.eq((select count(*) from public.search_creatives()), 0, 'suspended creative hidden from search');
  perform pg_temp.as_root();
  raise warning 'MONEY TESTS PASSED';
end $$;
