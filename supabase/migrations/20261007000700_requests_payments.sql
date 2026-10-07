-- Requests, quotes, payments and settlement (PRODUCT_SPEC §5–6, PAYMENTS §3.1).

-- ---------- internal helpers ----------

create or replace function public.booking_event(p_booking uuid, p_type text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.booking_events (booking_id, type, actor_id, data) values (p_booking, p_type, auth.uid(), p_data)
$$;

create or replace function public.system_message(p_booking uuid, p_key text, p_params jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.messages (booking_id, sender_id, kind, system_key, params) values (p_booking, null, 'system', p_key, p_params)
$$;

-- Posts one balanced ledger transaction. p_entries: [{"account":..,"user_id":..,"amount":..}]; zero rows skipped.
create or replace function public.ledger_post(p_booking uuid, p_type text, p_entries jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_txn uuid := gen_random_uuid();
  e jsonb;
begin
  for e in select * from jsonb_array_elements(p_entries) loop
    if (e ->> 'amount')::numeric <> 0 then
      insert into public.ledger_entries (txn_id, booking_id, account, user_id, amount_usd, entry_type, created_by)
      values (v_txn, p_booking, e ->> 'account', nullif(e ->> 'user_id', '')::uuid,
              round((e ->> 'amount')::numeric, 2), p_type, auth.uid());
    end if;
  end loop;
  return v_txn;
end $$;

-- Money currently held in escrow for a booking.
create or replace function public.escrow_held(p_booking uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount_usd), 0) from public.ledger_entries where booking_id = p_booking and account = 'escrow'
$$;

-- Is the creative's date taken by a manual block or another booking?
create or replace function public.creative_date_taken(p_creative uuid, p_date date, p_except_booking uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.availability_blocks
    where creative_id = p_creative and date = p_date
      and (source = 'manual' or booking_id is distinct from p_except_booking))
$$;

-- On-site creatives with "one job per day" need a free date.
create or replace function public.needs_free_date(p_creative uuid, p_work_mode text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_work_mode = 'on_site' and coalesce((select one_job_per_day from public.creative_profiles where user_id = p_creative), true)
$$;

create or replace function public.assert_active_caller() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then perform public.fail('NOT_SIGNED_IN'); end if;
  if not public.is_active_user(v_uid) then perform public.fail('ACCOUNT_SUSPENDED'); end if;
  return v_uid;
end $$;

-- ---------- requests ----------

create or replace function public.create_quote_request(
  p_creative_id uuid, p_category_id text, p_job_date date,
  p_event_type_id text default null, p_start_time time default null, p_hours int default null,
  p_governorate_id text default null, p_city_id text default null,
  p_project_type_id text default null, p_deliverables jsonb default null,
  p_package_id uuid default null, p_budget_min numeric default null, p_budget_max numeric default null,
  p_question_ids text[] default '{}'
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.assert_active_caller();
  v_mode text;
  v_id uuid;
begin
  if (select role from public.profiles where id = v_uid) <> 'client' then perform public.fail('CLIENTS_ONLY'); end if;
  if v_uid = p_creative_id then perform public.fail('INVALID_REQUEST'); end if;
  if (select count(*) from public.quote_requests where client_id = v_uid and status in ('pending', 'quoted'))
     >= public.setting_num('max_open_requests') then
    perform public.fail('TOO_MANY_OPEN_REQUESTS');
  end if;
  if not exists (select 1 from public.creative_profiles c join public.profiles p on p.id = c.user_id
                 where c.user_id = p_creative_id and c.verification_status = 'approved'
                   and c.accepting_requests and p.status = 'active') then
    perform public.fail('CREATIVE_UNAVAILABLE');
  end if;
  if not exists (select 1 from public.creative_categories where creative_id = p_creative_id and category_id = p_category_id) then
    perform public.fail('INVALID_CATEGORY');
  end if;
  select work_mode into v_mode from public.categories where id = p_category_id;
  if p_job_date is null or p_job_date < public.beirut_today() then perform public.fail('DATE_IN_PAST'); end if;
  if p_job_date > public.beirut_today() + 730 then perform public.fail('DATE_TOO_FAR'); end if;

  if v_mode = 'on_site' then
    if p_event_type_id is null or p_start_time is null or p_hours is null or p_city_id is null
       or not exists (select 1 from public.cities where id = p_city_id and governorate_id = p_governorate_id) then
      perform public.fail('MISSING_FIELDS');
    end if;
    if p_hours not between 1 and 24 then perform public.fail('INVALID_HOURS'); end if;
    if public.needs_free_date(p_creative_id, 'on_site') and public.creative_date_taken(p_creative_id, p_job_date) then
      perform public.fail('DATE_UNAVAILABLE');
    end if;
  else
    if p_project_type_id is null or p_deliverables is null then perform public.fail('MISSING_FIELDS'); end if;
  end if;

  if p_package_id is not null and not exists (select 1 from public.packages
       where id = p_package_id and creative_id = p_creative_id and category_id = p_category_id and is_active) then
    perform public.fail('INVALID_PACKAGE');
  end if;
  if p_budget_min is not null and p_budget_max is not null and p_budget_min > p_budget_max then
    perform public.fail('INVALID_BUDGET');
  end if;
  if coalesce(array_length(p_question_ids, 1), 0) > 5
     or exists (select 1 from unnest(p_question_ids) q
                where not exists (select 1 from public.preset_questions pq where pq.id = q and pq.category_id = p_category_id)) then
    perform public.fail('INVALID_QUESTIONS');
  end if;
  if exists (select 1 from public.quote_requests where client_id = v_uid and creative_id = p_creative_id
             and job_date = p_job_date and status in ('pending', 'quoted')) then
    perform public.fail('DUPLICATE_REQUEST');
  end if;

  insert into public.quote_requests (client_id, creative_id, category_id, work_mode, event_type_id, project_type_id,
    job_date, start_time, hours, governorate_id, city_id, deliverables, package_id, budget_min_usd, budget_max_usd,
    question_ids, expires_at)
  values (v_uid, p_creative_id, p_category_id, v_mode,
    case when v_mode = 'on_site' then p_event_type_id end,
    case when v_mode = 'remote' then p_project_type_id end,
    p_job_date,
    case when v_mode = 'on_site' then p_start_time end,
    case when v_mode = 'on_site' then p_hours end,
    case when v_mode = 'on_site' then p_governorate_id end,
    case when v_mode = 'on_site' then p_city_id end,
    case when v_mode = 'remote' then p_deliverables end,
    p_package_id, p_budget_min, p_budget_max, coalesce(p_question_ids, '{}'),
    now() + make_interval(hours => public.setting_num('request_expiry_hours')::int))
  returning id into v_id;

  perform public.notify(p_creative_id, 'new_request', jsonb_build_object('request_id', v_id), jsonb_build_object('route', '/requests/' || v_id));
  return v_id;
end $$;

create or replace function public.cancel_request(p_request_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.quote_requests;
begin
  select * into r from public.quote_requests where id = p_request_id for update;
  if not found or r.client_id <> auth.uid() then perform public.fail('NOT_FOUND'); end if;
  if r.status not in ('pending', 'quoted') then perform public.fail('INVALID_STATUS'); end if;
  update public.quote_requests set status = 'cancelled' where id = p_request_id;
  update public.quotes set status = 'declined' where request_id = p_request_id and status = 'sent';
end $$;

create or replace function public.decline_request(p_request_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.quote_requests;
begin
  select * into r from public.quote_requests where id = p_request_id for update;
  if not found or r.creative_id <> auth.uid() then perform public.fail('NOT_FOUND'); end if;
  if r.status <> 'pending' then perform public.fail('INVALID_STATUS'); end if;
  if p_reason not in ('unavailable', 'not_my_service', 'budget_too_low', 'too_far', 'other') then
    perform public.fail('INVALID_REASON');
  end if;
  update public.quote_requests set status = 'declined', decline_reason = p_reason,
    first_reply_at = coalesce(first_reply_at, now()) where id = p_request_id;
  perform public.notify(r.client_id, 'request_declined', jsonb_build_object('reason', p_reason), jsonb_build_object('route', '/bookings'));
end $$;

-- ---------- quotes ----------

create or replace function public.send_quote(
  p_request_id uuid, p_price numeric, p_answers jsonb default '{}', p_included text[] default '{}',
  p_delivery_days int default null, p_note text default '', p_valid_hours int default 48
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.assert_active_caller();
  r public.quote_requests;
  v_rule text;
  v_item text;
  v_rate numeric;
  v_id uuid;
begin
  select * into r from public.quote_requests where id = p_request_id for update;
  if not found or r.creative_id <> v_uid then perform public.fail('NOT_FOUND'); end if;
  if r.status <> 'pending' or r.expires_at < now() then perform public.fail('REQUEST_CLOSED'); end if;
  if p_price is null or p_price < 10 or p_price > 100000 or p_price <> round(p_price, 2) then perform public.fail('INVALID_PRICE'); end if;
  if p_valid_hours not in (24, 48, 72) then perform public.fail('INVALID_VALIDITY'); end if;
  if coalesce(array_length(p_included, 1), 0) > 12 then perform public.fail('TOO_MANY_ITEMS'); end if;
  if char_length(coalesce(p_note, '')) > 200 then perform public.fail('NOTE_TOO_LONG'); end if;

  -- contact check: record and return instead of raising (so the flag is kept)
  v_rule := public.contains_contact_info(p_note);
  if v_rule is null then
    foreach v_item in array coalesce(p_included, '{}') loop
      if char_length(v_item) > 80 then perform public.fail('ITEM_TOO_LONG'); end if;
      v_rule := coalesce(v_rule, public.contains_contact_info(v_item));
    end loop;
  end if;
  if v_rule is not null then
    perform public.record_contact_violation(v_uid, 'quotes', coalesce(nullif(p_note, ''), array_to_string(p_included, ' | ')), v_rule);
    return jsonb_build_object('ok', false, 'error', 'CONTACT_INFO_BLOCKED', 'rule', v_rule);
  end if;

  -- returning-client rate: an earlier completed booking between the same two people
  v_rate := case when exists (select 1 from public.bookings
                              where client_id = r.client_id and creative_id = v_uid and status = 'completed')
            then public.setting_num('repeat_commission_rate') else public.setting_num('commission_rate') end;

  insert into public.quotes (request_id, creative_id, client_id, price_usd, commission_rate, question_answers,
    included_items, delivery_days, note, valid_until)
  values (p_request_id, v_uid, r.client_id, p_price, v_rate, coalesce(p_answers, '{}'), coalesce(p_included, '{}'),
    p_delivery_days, coalesce(p_note, ''), now() + make_interval(hours => p_valid_hours))
  returning id into v_id;

  update public.quote_requests set status = 'quoted', first_reply_at = coalesce(first_reply_at, now()) where id = p_request_id;
  perform public.notify(r.client_id, 'quote_received', jsonb_build_object('price', p_price), jsonb_build_object('route', '/quote/' || v_id));
  return jsonb_build_object('ok', true, 'quote_id', v_id);
end $$;

create or replace function public.decline_quote(p_quote_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q public.quotes;
begin
  select * into q from public.quotes where id = p_quote_id for update;
  if not found or q.client_id <> auth.uid() then perform public.fail('NOT_FOUND'); end if;
  if q.status <> 'sent' then perform public.fail('INVALID_STATUS'); end if;
  update public.quotes set status = 'declined' where id = p_quote_id;
  update public.quote_requests set status = 'cancelled' where id = q.request_id and status = 'quoted';
  perform public.notify(q.creative_id, 'quote_declined', '{}', jsonb_build_object('route', '/requests'));
end $$;

create or replace function public.withdraw_quote(p_quote_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q public.quotes;
begin
  select * into q from public.quotes where id = p_quote_id for update;
  if not found or q.creative_id <> auth.uid() then perform public.fail('NOT_FOUND'); end if;
  if q.status <> 'sent' then perform public.fail('INVALID_STATUS'); end if;
  if exists (select 1 from public.bookings where quote_id = p_quote_id and status = 'awaiting_deposit') then
    perform public.fail('PAYMENT_IN_PROGRESS');
  end if;
  update public.quotes set status = 'withdrawn' where id = p_quote_id;
  -- back to pending so the creative can send a new quote while the request is open
  update public.quote_requests set status = case when expires_at > now() then 'pending' else 'expired' end
  where id = q.request_id and status = 'quoted';
  perform public.notify(q.client_id, 'quote_withdrawn', '{}', jsonb_build_object('route', '/bookings'));
end $$;

-- ---------- payments ----------

-- Starts a deposit (p_quote_id) or balance (p_booking_id) payment. Amounts are computed here, never by the app.
create or replace function public.start_payment(p_quote_id uuid default null, p_booking_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.assert_active_caller();
  q public.quotes;
  r public.quote_requests;
  b public.bookings;
  v_pay public.payments;
  v_deposit numeric;
  v_commission numeric;
  v_provider text := public.setting_text('payment_provider');
begin
  if (p_quote_id is null) = (p_booking_id is null) then perform public.fail('INVALID_ARGUMENTS'); end if;

  if p_quote_id is not null then
    select * into q from public.quotes where id = p_quote_id for update;
    if not found or q.client_id <> v_uid then perform public.fail('NOT_FOUND'); end if;
    if q.status <> 'sent' then perform public.fail('QUOTE_NOT_AVAILABLE'); end if;
    if q.valid_until < now() then perform public.fail('QUOTE_EXPIRED'); end if;
    select * into r from public.quote_requests where id = q.request_id;
    if r.job_date < public.beirut_today() then perform public.fail('DATE_IN_PAST'); end if;
    if not public.is_visible_creative(q.creative_id) then perform public.fail('CREATIVE_UNAVAILABLE'); end if;
    if public.needs_free_date(q.creative_id, r.work_mode) and public.creative_date_taken(q.creative_id, r.job_date) then
      perform public.fail('DATE_UNAVAILABLE');
    end if;

    -- reuse an in-progress attempt
    select * into b from public.bookings where quote_id = q.id and status = 'awaiting_deposit' for update;
    if found then
      select * into v_pay from public.payments where booking_id = b.id and kind = 'deposit' and status = 'pending'
        order by created_at desc limit 1;
      if found then
        return jsonb_build_object('payment_id', v_pay.id, 'booking_id', b.id, 'amount', v_pay.amount_usd, 'provider', v_pay.provider);
      end if;
    else
      v_deposit := round(q.price_usd * public.setting_num('deposit_rate'), 2);
      v_commission := round(q.price_usd * q.commission_rate, 2);
      insert into public.bookings (quote_id, request_id, client_id, creative_id, category_id, work_mode, event_type_id,
        project_type_id, job_date, start_time, hours, city_id, price_usd, deposit_usd, balance_usd, commission_rate,
        commission_usd, creative_share_usd, balance_due_date, status)
      values (q.id, r.id, q.client_id, q.creative_id, r.category_id, r.work_mode, r.event_type_id, r.project_type_id,
        r.job_date, r.start_time, r.hours, r.city_id, q.price_usd, v_deposit, q.price_usd - v_deposit, q.commission_rate,
        v_commission, q.price_usd - v_commission,
        greatest(r.job_date - public.setting_num('balance_due_days_before')::int, public.beirut_today()),
        'awaiting_deposit')
      returning * into b;
      perform public.booking_event(b.id, 'deposit_started');
    end if;

    insert into public.payments (booking_id, kind, amount_usd, provider)
    values (b.id, 'deposit', b.deposit_usd, v_provider) returning * into v_pay;
  else
    select * into b from public.bookings where id = p_booking_id for update;
    if not found or b.client_id <> v_uid then perform public.fail('NOT_FOUND'); end if;
    if b.status <> 'confirmed' then perform public.fail('INVALID_STATUS'); end if;
    select * into v_pay from public.payments where booking_id = b.id and kind = 'balance' and status = 'pending'
      order by created_at desc limit 1;
    if not found then
      insert into public.payments (booking_id, kind, amount_usd, provider)
      values (b.id, 'balance', b.balance_usd, v_provider) returning * into v_pay;
    end if;
  end if;

  return jsonb_build_object('payment_id', v_pay.id, 'booking_id', b.id, 'amount', v_pay.amount_usd, 'provider', v_pay.provider);
end $$;

-- Records a successful payment. Idempotent. Called by the provider webhook (service role) or the mock page.
create or replace function public._settle_payment(p_payment_id uuid, p_provider_ref text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  p public.payments;
  b public.bookings;
  v_ok boolean := true;
  v_req record;
begin
  select * into p from public.payments where id = p_payment_id for update;
  if not found then perform public.fail('NOT_FOUND'); end if;
  if p.status = 'succeeded' then return jsonb_build_object('ok', true, 'already', true, 'booking_id', p.booking_id); end if;

  select * into b from public.bookings where id = p.booking_id for update;
  update public.payments set status = 'succeeded', settled_at = now(),
    provider_ref = coalesce(provider_ref, p_provider_ref) where id = p.id;

  -- money arrived: external → escrow
  perform public.ledger_post(b.id, p.kind || '_received', jsonb_build_array(
    jsonb_build_object('account', 'external', 'amount', -p.amount_usd),
    jsonb_build_object('account', 'escrow', 'amount', p.amount_usd)));
  perform public.booking_event(b.id, p.kind || '_paid', jsonb_build_object('amount', p.amount_usd));

  if p.kind = 'deposit' then
    -- the attempt may have expired or the date been taken meanwhile
    if b.status not in ('awaiting_deposit', 'expired_unpaid_deposit')
       or (public.needs_free_date(b.creative_id, b.work_mode) and public.creative_date_taken(b.creative_id, b.job_date, b.id))
       or not public.is_visible_creative(b.creative_id) then
      v_ok := false;
    end if;

    if v_ok then
      update public.bookings set status = 'confirmed', contact_unlocked_at = now() where id = b.id;
      update public.quotes set status = 'accepted' where id = b.quote_id;
      update public.quote_requests set status = 'booked' where id = b.request_id;
      if b.work_mode = 'on_site' then
        insert into public.availability_blocks (creative_id, date, source, booking_id)
        values (b.creative_id, b.job_date, 'booking', b.id) on conflict do nothing;
      end if;
      -- one on-site job per day: close other open requests for that date
      if public.needs_free_date(b.creative_id, b.work_mode) then
        for v_req in
          update public.quote_requests set status = 'date_unavailable'
          where creative_id = b.creative_id and job_date = b.job_date and id <> b.request_id
            and status in ('pending', 'quoted') and work_mode = 'on_site'
          returning id, client_id
        loop
          update public.quotes set status = 'expired' where request_id = v_req.id and status = 'sent';
          perform public.notify(v_req.client_id, 'date_unavailable', '{}', jsonb_build_object('route', '/bookings'));
        end loop;
      end if;
      perform public.booking_event(b.id, 'contact_unlocked');
      perform public.system_message(b.id, 'deposit_paid');
      perform public.notify(b.client_id, 'deposit_confirmed', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
      perform public.notify(b.creative_id, 'quote_accepted', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
    end if;
  else
    if b.status = 'confirmed' then
      update public.bookings set status = 'paid_in_full' where id = b.id;
      perform public.system_message(b.id, 'balance_paid');
      perform public.notify(b.client_id, 'balance_paid', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
      perform public.notify(b.creative_id, 'balance_paid_creative', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
    else
      v_ok := false;
    end if;
  end if;

  if not v_ok then
    -- money we can't use: return all of it to the client
    perform public.ledger_post(b.id, 'refund_unusable_payment', jsonb_build_array(
      jsonb_build_object('account', 'escrow', 'amount', -p.amount_usd),
      jsonb_build_object('account', 'refunds_payable', 'user_id', b.client_id, 'amount', p.amount_usd)));
    insert into public.refunds (booking_id, client_id, amount_usd, reason) values (b.id, b.client_id, p.amount_usd, 'payment_not_usable');
    if p.kind = 'deposit' and b.status in ('awaiting_deposit', 'expired_unpaid_deposit') then
      update public.bookings set status = 'cancelled_by_admin', cancelled_at = now(), cancel_reason = 'date_unavailable' where id = b.id;
    end if;
    perform public.booking_event(b.id, 'payment_refunded', jsonb_build_object('amount', p.amount_usd));
    perform public.notify(b.client_id, 'payment_refunded', jsonb_build_object('amount', p.amount_usd), jsonb_build_object('route', '/booking/' || b.id));
    perform public.notify_admins('admin_refund_pending', jsonb_build_object('booking', b.code));
  end if;

  return jsonb_build_object('ok', v_ok, 'booking_id', b.id);
end $$;

create or replace function public._fail_payment(p_payment_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare p public.payments;
begin
  select * into p from public.payments where id = p_payment_id for update;
  if not found or p.status <> 'pending' then return; end if;
  update public.payments set status = p_status, settled_at = now() where id = p.id;
  if p.kind = 'deposit' then
    update public.bookings set status = 'expired_unpaid_deposit' where id = p.booking_id and status = 'awaiting_deposit';
    perform public.booking_event(p.booking_id, 'deposit_failed');
    perform public.notify((select client_id from public.bookings where id = p.booking_id), 'deposit_failed', '{}',
      jsonb_build_object('route', '/quote/' || (select quote_id from public.bookings where id = p.booking_id)));
  end if;
end $$;

-- Provider webhook entry point (Edge Function with the service role).
create or replace function public.settle_payment(p_payment_id uuid, p_provider_ref text) returns jsonb
language sql security definer set search_path = public as $$ select public._settle_payment(p_payment_id, p_provider_ref) $$;
create or replace function public.fail_payment(p_payment_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('failed', 'expired') then perform public.fail('INVALID_STATUS'); end if;
  perform public._fail_payment(p_payment_id, p_status);
end $$;

-- DEV ONLY mock payment page. Refused unless the provider is 'mock' and allow_mock_payments is true.
create or replace function public.mock_pay(p_payment_id uuid, p_succeed boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.payments;
begin
  if public.setting_text('payment_provider') <> 'mock' or public.setting_text('allow_mock_payments') <> 'true' then
    perform public.fail('MOCK_PAYMENTS_DISABLED');
  end if;
  select * into p from public.payments where id = p_payment_id;
  if not found or p.provider <> 'mock'
     or (select client_id from public.bookings where id = p.booking_id) <> auth.uid() then
    perform public.fail('NOT_FOUND');
  end if;
  if p_succeed then
    return public._settle_payment(p.id, 'mock_' || p.id);
  end if;
  perform public._fail_payment(p.id, 'failed');
  return jsonb_build_object('ok', false, 'booking_id', p.booking_id);
end $$;

-- ---------- grants ----------

revoke all on function public.booking_event(uuid, text, jsonb), public.system_message(uuid, text, jsonb),
  public.ledger_post(uuid, text, jsonb), public._settle_payment(uuid, text), public._fail_payment(uuid, text),
  public.settle_payment(uuid, text), public.fail_payment(uuid, text)
  from public, anon, authenticated;
grant execute on function public.settle_payment(uuid, text), public.fail_payment(uuid, text) to service_role;

revoke all on function public.create_quote_request(uuid, text, date, text, time, int, text, text, text, jsonb, uuid, numeric, numeric, text[]),
  public.cancel_request(uuid), public.decline_request(uuid, text),
  public.send_quote(uuid, numeric, jsonb, text[], int, text, int), public.decline_quote(uuid), public.withdraw_quote(uuid),
  public.start_payment(uuid, uuid), public.mock_pay(uuid, boolean), public.escrow_held(uuid),
  public.creative_date_taken(uuid, date, uuid), public.needs_free_date(uuid, text), public.assert_active_caller()
  from public, anon;
grant execute on function public.create_quote_request(uuid, text, date, text, time, int, text, text, text, jsonb, uuid, numeric, numeric, text[]),
  public.cancel_request(uuid), public.decline_request(uuid, text),
  public.send_quote(uuid, numeric, jsonb, text[], int, text, int), public.decline_quote(uuid), public.withdraw_quote(uuid),
  public.start_payment(uuid, uuid), public.mock_pay(uuid, boolean)
  to authenticated;
