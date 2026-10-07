-- Wallet & payouts, refunds, admin actions, search, dashboards, account deletion, cron.

-- ---------- wallet ----------

create or replace function public.my_wallet() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  return jsonb_build_object(
    'available', coalesce((select sum(amount_usd) from public.ledger_entries where account = 'creative_available' and user_id = v_uid), 0),
    'pending_payout', coalesce((select sum(amount_usd) from public.ledger_entries where account = 'payouts_pending' and user_id = v_uid), 0),
    -- "held" = the creative's future share of money currently in escrow (display only)
    'held', coalesce((select sum(round(public.escrow_held(b.id) * (1 - b.commission_rate), 2))
                      from public.bookings b where b.creative_id = v_uid
                        and b.status in ('confirmed', 'paid_in_full', 'awaiting_confirmation', 'disputed')), 0),
    'earned_this_month', coalesce((select sum(amount_usd) from public.ledger_entries
                      where account = 'creative_available' and user_id = v_uid and amount_usd > 0
                        and date_trunc('month', created_at at time zone 'Asia/Beirut') = date_trunc('month', now() at time zone 'Asia/Beirut')), 0),
    'whish_phone', (select whish_phone_e164 from public.private_contacts where user_id = v_uid),
    'min_payout', public.setting_num('min_payout_usd'));
end $$;

-- Activity list for the wallet (the creative's own ledger lines).
create or replace function public.my_wallet_activity(p_limit int default 30, p_offset int default 0)
returns table (id bigint, created_at timestamptz, entry_type text, account text, amount_usd numeric, booking_code text, booking_id uuid)
language sql stable security definer set search_path = public as $$
  select l.id, l.created_at, l.entry_type, l.account, l.amount_usd, b.code, b.id
  from public.ledger_entries l left join public.bookings b on b.id = l.booking_id
  where l.user_id = auth.uid() and l.account in ('creative_available', 'payouts_pending')
  order by l.id desc limit least(p_limit, 100) offset p_offset
$$;

create or replace function public.request_payout(p_amount numeric) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.assert_active_caller();
  v_available numeric;
  v_phone text;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('payout:' || v_uid));
  select coalesce(sum(amount_usd), 0) into v_available from public.ledger_entries where account = 'creative_available' and user_id = v_uid;
  if p_amount is null or p_amount <> round(p_amount, 2) or p_amount < public.setting_num('min_payout_usd') then perform public.fail('BELOW_MINIMUM'); end if;
  if p_amount > v_available then perform public.fail('INSUFFICIENT_FUNDS'); end if;
  if exists (select 1 from public.payout_requests where creative_id = v_uid and status = 'requested') then perform public.fail('PAYOUT_ALREADY_OPEN'); end if;
  select whish_phone_e164 into v_phone from public.private_contacts where user_id = v_uid;
  if v_phone is null then perform public.fail('NO_WHISH_PHONE'); end if;

  insert into public.payout_requests (creative_id, amount_usd, whish_phone_e164) values (v_uid, p_amount, v_phone) returning id into v_id;
  perform public.ledger_post(null, 'payout_requested', jsonb_build_array(
    jsonb_build_object('account', 'creative_available', 'user_id', v_uid, 'amount', -p_amount),
    jsonb_build_object('account', 'payouts_pending', 'user_id', v_uid, 'amount', p_amount)));
  perform public.notify_admins('admin_new_payout', jsonb_build_object('amount', p_amount));
  return v_id;
end $$;

create or replace function public.mark_payout_sent(p_id uuid, p_reference text) returns void
language plpgsql security definer set search_path = public as $$
declare pr public.payout_requests;
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  if coalesce(trim(p_reference), '') = '' then perform public.fail('REFERENCE_REQUIRED'); end if;
  select * into pr from public.payout_requests where id = p_id for update;
  if not found or pr.status <> 'requested' then perform public.fail('INVALID_STATUS'); end if;
  update public.payout_requests set status = 'sent', whish_reference = trim(p_reference), processed_by = auth.uid(), processed_at = now() where id = p_id;
  perform public.ledger_post(null, 'payout_sent', jsonb_build_array(
    jsonb_build_object('account', 'payouts_pending', 'user_id', pr.creative_id, 'amount', -pr.amount_usd),
    jsonb_build_object('account', 'external', 'amount', pr.amount_usd)));
  perform public.notify(pr.creative_id, 'payout_sent', jsonb_build_object('amount', pr.amount_usd), jsonb_build_object('route', '/wallet'));
  perform public.audit('mark_payout_sent', 'payout_requests', p_id::text, jsonb_build_object('reference', p_reference, 'amount', pr.amount_usd));
end $$;

create or replace function public.reject_payout(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare pr public.payout_requests;
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  select * into pr from public.payout_requests where id = p_id for update;
  if not found or pr.status <> 'requested' then perform public.fail('INVALID_STATUS'); end if;
  update public.payout_requests set status = 'rejected', reject_reason = p_reason, processed_by = auth.uid(), processed_at = now() where id = p_id;
  perform public.ledger_post(null, 'payout_rejected', jsonb_build_array(
    jsonb_build_object('account', 'payouts_pending', 'user_id', pr.creative_id, 'amount', -pr.amount_usd),
    jsonb_build_object('account', 'creative_available', 'user_id', pr.creative_id, 'amount', pr.amount_usd)));
  perform public.notify(pr.creative_id, 'payout_rejected', jsonb_build_object('reason', p_reason), jsonb_build_object('route', '/wallet'));
  perform public.audit('reject_payout', 'payout_requests', p_id::text, jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.mark_refund_sent(p_id uuid, p_reference text) returns void
language plpgsql security definer set search_path = public as $$
declare rf public.refunds;
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  if coalesce(trim(p_reference), '') = '' then perform public.fail('REFERENCE_REQUIRED'); end if;
  select * into rf from public.refunds where id = p_id for update;
  if not found or rf.status <> 'pending' then perform public.fail('INVALID_STATUS'); end if;
  update public.refunds set status = 'sent', whish_reference = trim(p_reference), processed_by = auth.uid(), processed_at = now() where id = p_id;
  perform public.ledger_post(rf.booking_id, 'refund_sent', jsonb_build_array(
    jsonb_build_object('account', 'refunds_payable', 'user_id', rf.client_id, 'amount', -rf.amount_usd),
    jsonb_build_object('account', 'external', 'amount', rf.amount_usd)));
  perform public.notify(rf.client_id, 'refund_sent', jsonb_build_object('amount', rf.amount_usd), jsonb_build_object('route', '/booking/' || rf.booking_id));
  perform public.audit('mark_refund_sent', 'refunds', p_id::text, jsonb_build_object('reference', p_reference, 'amount', rf.amount_usd));
end $$;

-- ---------- admin ----------

create or replace function public.review_creative(p_creative uuid, p_approve boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  if not p_approve and coalesce(trim(p_reason), '') = '' then perform public.fail('REASON_REQUIRED'); end if;
  update public.creative_profiles set
    verification_status = case when p_approve then 'approved' else 'rejected' end,
    rejection_reason = case when p_approve then null else p_reason end,
    verified_at = case when p_approve then now() else verified_at end
  where user_id = p_creative and verification_status in ('pending', 'approved', 'rejected');
  if not found then perform public.fail('INVALID_STATUS'); end if;
  perform public.notify(p_creative, case when p_approve then 'verification_approved' else 'verification_rejected' end,
    jsonb_build_object('reason', p_reason));
  perform public.audit(case when p_approve then 'approve_creative' else 'reject_creative' end, 'creative_profiles', p_creative::text,
    jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.set_user_status(p_user uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  if p_status not in ('active', 'suspended', 'banned') then perform public.fail('INVALID_STATUS'); end if;
  if p_user = auth.uid() then perform public.fail('CANNOT_CHANGE_SELF'); end if;
  update public.profiles set status = p_status where id = p_user and status <> 'deleted';
  perform public.notify(p_user, case p_status when 'active' then 'account_reactivated' else 'account_suspended' end);
  perform public.audit('set_user_status', 'profiles', p_user::text, jsonb_build_object('status', p_status, 'note', p_note));
end $$;

create or replace function public.remove_strike(p_flag uuid) returns void
language plpgsql security definer set search_path = public as $$
declare f public.moderation_flags;
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  select * into f from public.moderation_flags where id = p_flag for update;
  if not found or f.removed then perform public.fail('INVALID_STATUS'); end if;
  update public.moderation_flags set removed = true, reviewed_by = auth.uid(), reviewed_at = now() where id = p_flag;
  if f.action = 'strike' then
    update public.profiles set strikes = greatest(strikes - 1, 0) where id = f.user_id;
  end if;
  perform public.audit('remove_strike', 'moderation_flags', p_flag::text, jsonb_build_object('user', f.user_id));
end $$;

create or replace function public.close_report(p_report uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  update public.reports set status = 'closed' where id = p_report;
  perform public.audit('close_report', 'reports', p_report::text);
end $$;

create or replace function public.update_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v numeric;
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  if not exists (select 1 from public.platform_settings where key = p_key) then perform public.fail('UNKNOWN_SETTING'); end if;
  if p_key in ('commission_rate', 'repeat_commission_rate', 'deposit_rate', 'cancel_fee_rate') then
    v := (p_value #>> '{}')::numeric;
    if v < 0 or v > 0.5 then perform public.fail('INVALID_VALUE'); end if;
  elsif p_key in ('payment_provider') then
    if p_value #>> '{}' not in ('mock', 'whish') then perform public.fail('INVALID_VALUE'); end if;
  elsif p_key in ('allow_mock_payments') then
    if p_value #>> '{}' not in ('true', 'false') then perform public.fail('INVALID_VALUE'); end if;
  else
    v := (p_value #>> '{}')::numeric;
    if v < 0 or v > 10000 then perform public.fail('INVALID_VALUE'); end if;
  end if;
  perform public.audit('update_setting', 'platform_settings', p_key,
    jsonb_build_object('from', (select value from public.platform_settings where key = p_key), 'to', p_value));
  update public.platform_settings set value = p_value, updated_at = now(), updated_by = auth.uid() where key = p_key;
end $$;

create or replace function public.admin_cancel_booking(p_booking uuid, p_client_refund numeric, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_split jsonb;
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  if coalesce(trim(p_note), '') = '' then perform public.fail('NOTE_REQUIRED'); end if;
  select * into b from public.bookings where id = p_booking for update;
  if b.status not in ('confirmed', 'paid_in_full', 'awaiting_confirmation', 'disputed') then perform public.fail('INVALID_STATUS'); end if;
  v_split := public._split_held(b, p_client_refund, 'admin_cancel');
  update public.disputes set status = 'resolved', client_refund_usd = p_client_refund, admin_note = p_note,
    resolved_by = auth.uid(), resolved_at = now() where booking_id = b.id and status = 'open';
  update public.bookings set status = 'cancelled_by_admin', cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = p_note where id = b.id;
  perform public.booking_event(b.id, 'cancelled', v_split || jsonb_build_object('by', 'admin'));
  perform public.notify(b.client_id, 'cancelled_by_admin', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
  perform public.notify(b.creative_id, 'cancelled_by_admin', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
  perform public.audit('admin_cancel_booking', 'bookings', b.id::text, v_split || jsonb_build_object('note', p_note));
  return v_split;
end $$;

create or replace function public.admin_force_complete(p_booking uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  if coalesce(trim(p_note), '') = '' then perform public.fail('NOTE_REQUIRED'); end if;
  select * into b from public.bookings where id = p_booking for update;
  if b.status = 'disputed' then
    update public.disputes set status = 'resolved', client_refund_usd = 0, admin_note = p_note, resolved_by = auth.uid(), resolved_at = now()
    where booking_id = b.id and status = 'open';
    update public.bookings set status = 'awaiting_confirmation' where id = b.id;
  end if;
  perform public._complete_booking(b.id, 'admin');
  perform public.audit('admin_force_complete', 'bookings', b.id::text, jsonb_build_object('note', p_note));
end $$;

create or replace function public.admin_overview(p_month date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_month date := date_trunc('month', coalesce(p_month, public.beirut_today()))::date;
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  return jsonb_build_object(
    'month', v_month,
    'booked_value', coalesce((select sum(price_usd) from public.bookings where contact_unlocked_at is not null
       and date_trunc('month', contact_unlocked_at at time zone 'Asia/Beirut')::date = v_month), 0),
    'booked_value_prev', coalesce((select sum(price_usd) from public.bookings where contact_unlocked_at is not null
       and date_trunc('month', contact_unlocked_at at time zone 'Asia/Beirut')::date = (v_month - interval '1 month')::date), 0),
    'revenue', coalesce((select sum(amount_usd) from public.ledger_entries where account = 'platform_revenue'
       and date_trunc('month', created_at at time zone 'Asia/Beirut')::date = v_month), 0),
    'held_in_escrow', coalesce((select sum(amount_usd) from public.ledger_entries where account = 'escrow'), 0),
    'held_bookings', (select count(*) from (select booking_id from public.ledger_entries where account = 'escrow'
       group by booking_id having sum(amount_usd) > 0) x),
    'active_bookings', (select count(*) from public.bookings where status in ('confirmed', 'paid_in_full', 'awaiting_confirmation', 'disputed')),
    'jobs_this_week', (select count(*) from public.bookings where status in ('confirmed', 'paid_in_full')
       and job_date between public.beirut_today() and public.beirut_today() + 6),
    'open_disputes', (select count(*) from public.disputes where status = 'open'),
    'pending_verifications', (select count(*) from public.creative_profiles where verification_status = 'pending'),
    'payout_requests', (select count(*) from public.payout_requests where status = 'requested'),
    'refunds_pending', (select count(*) from public.refunds where status = 'pending'),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'flags_7d', (select count(*) from public.moderation_flags where created_at > now() - interval '7 days'));
end $$;

create or replace function public.admin_revenue_monthly()
returns table (month date, revenue numeric, booked_value numeric, bookings bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  return query
  with m as (
    select date_trunc('month', created_at at time zone 'Asia/Beirut')::date as month, sum(amount_usd) as revenue
    from public.ledger_entries where account = 'platform_revenue' group by 1
  ), b as (
    select date_trunc('month', contact_unlocked_at at time zone 'Asia/Beirut')::date as month, sum(price_usd) as booked, count(*) as n
    from public.bookings where contact_unlocked_at is not null group by 1
  )
  select coalesce(m.month, b.month), coalesce(m.revenue, 0), coalesce(b.booked, 0), coalesce(b.n, 0)
  from m full join b on b.month = m.month order by 1 desc;
end $$;

-- Every booking's money position (admin).
create or replace function public.admin_booking_money(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  return jsonb_build_object(
    'paid', coalesce((select sum(amount_usd) from public.payments where booking_id = p_booking and status = 'succeeded'), 0),
    'held', public.escrow_held(p_booking),
    'released', coalesce((select sum(amount_usd) from public.ledger_entries where booking_id = p_booking and account = 'creative_available'), 0),
    'refunded', coalesce((select sum(amount_usd) from public.ledger_entries where booking_id = p_booking and account = 'refunds_payable' and amount_usd > 0), 0),
    'platform', coalesce((select sum(amount_usd) from public.ledger_entries where booking_id = p_booking and account = 'platform_revenue'), 0));
end $$;

-- ---------- search ----------

create or replace function public.search_creatives(
  p_category text default null, p_governorate text default null, p_date date default null,
  p_min_price numeric default null, p_max_price numeric default null, p_min_rating numeric default null,
  p_include_travel boolean default true, p_query text default null, p_sort text default 'top_rated',
  p_limit int default 20, p_offset int default 0, p_ids uuid[] default null
) returns table (
  id uuid, full_name text, avatar_path text, headline text, category_id text, category_ids text[],
  base_city_id text, travels boolean, rating_avg numeric, rating_count int, jobs_done int,
  median_reply_minutes int, starting_price_usd numeric, photos text[], created_at timestamptz,
  serves_area boolean, total_count bigint
) language sql stable security definer set search_path = public as $$
  with base as (
    select c.*, p.full_name, p.avatar_path,
      (select array_agg(cc.category_id order by cc.sort, cc.category_id) from public.creative_categories cc where cc.creative_id = c.user_id) as cats,
      (select array_agg(pi.storage_path order by pi.sort, pi.created_at) from (
          select storage_path, sort, created_at from public.portfolio_items where creative_id = c.user_id order by sort, created_at limit 3) pi) as pics,
      (c.rating_avg * c.rating_count + 4.5 * 5) / (c.rating_count + 5) as bayes,
      (p_governorate is null or p_governorate = any(c.service_governorate_ids)) as serves
    from public.creative_profiles c join public.profiles p on p.id = c.user_id
    where c.verification_status = 'approved' and c.accepting_requests and p.status = 'active'
      and (p_ids is null or c.user_id = any(p_ids))
  )
  select b.user_id, b.full_name, b.avatar_path, b.headline,
    coalesce(case when p_category = any(b.cats) then p_category end, b.cats[1]), b.cats,
    b.base_city_id, b.travels, b.rating_avg, b.rating_count, b.jobs_done, b.median_reply_minutes,
    b.starting_price_usd, coalesce(b.pics, '{}'), b.created_at, b.serves, count(*) over ()
  from base b
  where (p_category is null or p_category = any(b.cats))
    and (b.serves or (coalesce(p_include_travel, true) and b.travels))
    and (p_date is null or not b.one_job_per_day or not exists (
         select 1 from public.availability_blocks a where a.creative_id = b.user_id and a.date = p_date))
    and (p_min_price is null or b.starting_price_usd >= p_min_price)
    and (p_max_price is null or b.starting_price_usd <= p_max_price)
    and (p_min_rating is null or b.rating_avg >= p_min_rating)
    and (p_query is null or trim(p_query) = '' or b.full_name ilike '%' || trim(p_query) || '%'
         or b.headline ilike '%' || trim(p_query) || '%'
         or exists (select 1 from public.categories cat where cat.id = any(b.cats)
                    and (cat.name_en ilike '%' || trim(p_query) || '%' or cat.name_ar ilike '%' || trim(p_query) || '%')))
  order by
    case when p_sort = 'price_asc' then b.starting_price_usd end asc nulls last,
    case when p_sort = 'price_desc' then b.starting_price_usd end desc nulls last,
    case when p_sort = 'fastest_reply' then b.median_reply_minutes end asc nulls last,
    case when p_sort = 'newest' then b.verified_at end desc nulls last,
    b.serves desc, b.bayes desc, b.rating_count desc, b.user_id
  limit least(coalesce(p_limit, 20), 50) offset coalesce(p_offset, 0)
$$;

-- ---------- account deletion (store requirement) ----------

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then perform public.fail('NOT_SIGNED_IN'); end if;
  if exists (select 1 from public.bookings where v_uid in (client_id, creative_id)
             and status in ('awaiting_deposit', 'confirmed', 'paid_in_full', 'awaiting_confirmation', 'disputed')) then
    perform public.fail('ACTIVE_BOOKINGS');
  end if;
  if coalesce((select sum(amount_usd) from public.ledger_entries where user_id = v_uid
               and account in ('creative_available', 'payouts_pending', 'refunds_payable')), 0) <> 0 then
    perform public.fail('MONEY_OWED');
  end if;
  update public.quote_requests set status = 'cancelled' where v_uid in (client_id, creative_id) and status in ('pending', 'quoted');
  update public.quotes set status = 'withdrawn' where v_uid in (client_id, creative_id) and status = 'sent';
  update public.creative_profiles set accepting_requests = false, headline = '', bio = '' where user_id = v_uid;
  delete from public.portfolio_items where creative_id = v_uid;
  delete from public.push_tokens where user_id = v_uid;
  delete from public.favorites where client_id = v_uid;
  update public.private_contacts set phone_e164 = null, whish_phone_e164 = null where user_id = v_uid;
  update public.profiles set status = 'deleted', full_name = 'Deleted user', avatar_path = null where id = v_uid;
  perform public.audit('delete_account', 'profiles', v_uid::text);
end $$;

-- ---------- dev helpers (refused unless mock payments are allowed) ----------

-- Moves a booking's dates back by p_days so the jobs can be tested without waiting.
create or replace function public.dev_shift_booking(p_booking uuid, p_days int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() or public.setting_text('allow_mock_payments') <> 'true' then perform public.fail('DEV_ONLY'); end if;
  update public.bookings set job_date = job_date - p_days, balance_due_date = balance_due_date - p_days,
    done_at = done_at - make_interval(days => p_days), auto_confirm_at = auto_confirm_at - make_interval(days => p_days)
  where id = p_booking;
  update public.availability_blocks set date = date - p_days where booking_id = p_booking;
end $$;

create or replace function public.dev_run_jobs() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() or public.setting_text('allow_mock_payments') <> 'true' then perform public.fail('DEV_ONLY'); end if;
  return jsonb_build_object(
    'expired_requests', public.job_expire_requests(),
    'expired_quotes', public.job_expire_quotes(),
    'expired_deposits', public.job_expire_unpaid_deposits(),
    'cancelled_unpaid', public.job_cancel_unpaid_balances(),
    'onsite_done', public.job_mark_onsite_done(),
    'auto_confirmed', public.job_auto_confirm());
end $$;

-- ---------- grants ----------

revoke all on function public.my_wallet(), public.my_wallet_activity(int, int), public.request_payout(numeric),
  public.mark_payout_sent(uuid, text), public.reject_payout(uuid, text), public.mark_refund_sent(uuid, text),
  public.review_creative(uuid, boolean, text), public.set_user_status(uuid, text, text), public.remove_strike(uuid),
  public.close_report(uuid), public.update_setting(text, jsonb), public.admin_cancel_booking(uuid, numeric, text),
  public.admin_force_complete(uuid, text), public.admin_overview(date), public.admin_revenue_monthly(),
  public.admin_booking_money(uuid),
  public.search_creatives(text, text, date, numeric, numeric, numeric, boolean, text, text, int, int, uuid[]),
  public.delete_my_account(), public.dev_shift_booking(uuid, int), public.dev_run_jobs()
  from public, anon;
grant execute on function public.my_wallet(), public.my_wallet_activity(int, int), public.request_payout(numeric),
  public.mark_payout_sent(uuid, text), public.reject_payout(uuid, text), public.mark_refund_sent(uuid, text),
  public.review_creative(uuid, boolean, text), public.set_user_status(uuid, text, text), public.remove_strike(uuid),
  public.close_report(uuid), public.update_setting(text, jsonb), public.admin_cancel_booking(uuid, numeric, text),
  public.admin_force_complete(uuid, text), public.admin_overview(date), public.admin_revenue_monthly(),
  public.admin_booking_money(uuid),
  public.search_creatives(text, text, date, numeric, numeric, numeric, boolean, text, text, int, int, uuid[]),
  public.delete_my_account(), public.dev_shift_booking(uuid, int), public.dev_run_jobs()
  to authenticated;

-- ---------- scheduled jobs ----------
-- pg_cron must be enabled in Supabase (Database → Extensions). Skipped quietly where it isn't available.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('expire_requests', '*/5 * * * *', 'select public.job_expire_requests()');
  perform cron.schedule('expire_quotes', '*/5 * * * *', 'select public.job_expire_quotes()');
  perform cron.schedule('notify_expiring', '*/10 * * * *', 'select public.job_notify_expiring()');
  perform cron.schedule('expire_unpaid_deposits', '*/5 * * * *', 'select public.job_expire_unpaid_deposits()');
  perform cron.schedule('balance_reminders', '0 * * * *', 'select public.job_send_balance_reminders()');
  perform cron.schedule('job_tomorrow', '0 * * * *', 'select public.job_notify_job_tomorrow()');
  -- 00:05 Beirut ≈ 21:05 UTC (UTC+3); the function itself uses Beirut dates, so a few minutes' drift is harmless
  perform cron.schedule('cancel_unpaid_balances', '5 21 * * *', 'select public.job_cancel_unpaid_balances()');
  perform cron.schedule('mark_onsite_done', '*/10 * * * *', 'select public.job_mark_onsite_done()');
  perform cron.schedule('auto_confirm', '*/10 * * * *', 'select public.job_auto_confirm()');
  perform cron.schedule('recompute_stats', '30 0 * * *', 'select public.job_recompute_creative_stats()');
exception when others then
  raise notice 'pg_cron not available (%). Schedule the jobs after enabling it.', sqlerrm;
end $$;
