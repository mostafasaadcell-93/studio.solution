-- Completion, cancellations, disputes, reviews, scheduled jobs (PRODUCT_SPEC §5–7, §10).

-- ---------- completion ----------

create or replace function public._complete_booking(p_booking uuid, p_by text) returns void
language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
  v_held numeric;
begin
  select * into b from public.bookings where id = p_booking for update;
  if b.status not in ('awaiting_confirmation', 'paid_in_full') then perform public.fail('INVALID_STATUS'); end if;
  v_held := public.escrow_held(b.id);
  if v_held <> b.price_usd then perform public.fail('NOT_PAID_IN_FULL'); end if;

  perform public.ledger_post(b.id, 'release', jsonb_build_array(
    jsonb_build_object('account', 'escrow', 'amount', -b.price_usd),
    jsonb_build_object('account', 'creative_available', 'user_id', b.creative_id, 'amount', b.creative_share_usd),
    jsonb_build_object('account', 'platform_revenue', 'amount', b.commission_usd)));
  update public.bookings set status = 'completed', completed_at = now(), completed_by = p_by,
    done_at = coalesce(done_at, now()) where id = b.id;
  update public.creative_profiles set jobs_done = jobs_done + 1 where user_id = b.creative_id;
  perform public.booking_event(b.id, 'completed', jsonb_build_object('by', p_by));
  perform public.system_message(b.id, 'booking_completed');
  perform public.notify(b.client_id, 'booking_completed', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id || '/review'));
  perform public.notify(b.creative_id, 'payment_released', jsonb_build_object('amount', b.creative_share_usd), jsonb_build_object('route', '/wallet'));
end $$;

-- Remote jobs: the creative marks the work as delivered.
create or replace function public.mark_delivered(p_booking uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.creative_id <> auth.uid() then perform public.fail('NOT_FOUND'); end if;
  if b.work_mode <> 'remote' then perform public.fail('ONSITE_AUTO_DONE'); end if;
  if b.status <> 'paid_in_full' then perform public.fail('INVALID_STATUS'); end if;
  update public.bookings set status = 'awaiting_confirmation', delivered_at = now(), done_at = now(),
    auto_confirm_at = now() + make_interval(hours => public.setting_num('auto_confirm_hours')::int)
  where id = b.id;
  perform public.booking_event(b.id, 'delivered');
  perform public.system_message(b.id, 'delivered');
  perform public.notify(b.client_id, 'job_delivered', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
end $$;

create or replace function public.confirm_booking(p_booking uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.client_id <> auth.uid() then perform public.fail('NOT_FOUND'); end if;
  if b.status <> 'awaiting_confirmation' then perform public.fail('INVALID_STATUS'); end if;
  perform public._complete_booking(b.id, 'client');
end $$;

-- ---------- cancellations ----------

-- Computes the exact split for a cancellation without changing anything.
-- Returns amounts the client gets back, the creative gets, the platform keeps.
create or replace function public._cancellation_split(b public.bookings, p_actor text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_paid numeric := public.escrow_held(b.id);
  v_days int := b.job_date - public.beirut_today();
  v_fee numeric;
  v_creative_part numeric;
  v_commission numeric;
begin
  if p_actor = 'creative' then
    return jsonb_build_object('paid', v_paid, 'refund', v_paid, 'creative', 0, 'platform', 0, 'policy', 'creative_cancel', 'days_before', v_days);
  end if;
  if v_days >= public.setting_num('free_cancel_days_before') then
    v_fee := round(v_paid * public.setting_num('cancel_fee_rate'), 2);
    return jsonb_build_object('paid', v_paid, 'refund', v_paid - v_fee, 'creative', 0, 'platform', v_fee, 'policy', 'early', 'days_before', v_days);
  end if;
  -- late (or unpaid balance): the deposit goes to the creative minus commission
  v_creative_part := least(b.deposit_usd, v_paid);
  v_commission := round(v_creative_part * b.commission_rate, 2);
  return jsonb_build_object('paid', v_paid, 'refund', v_paid - v_creative_part, 'creative', v_creative_part - v_commission,
    'platform', v_commission, 'policy', 'late', 'days_before', v_days);
end $$;

-- Applies a split: escrow → refund / creative / platform. Creates the refund row.
create or replace function public._apply_split(b public.bookings, p_split jsonb, p_type text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_paid numeric := (p_split ->> 'paid')::numeric;
  v_refund numeric := (p_split ->> 'refund')::numeric;
begin
  if v_paid > 0 then
    perform public.ledger_post(b.id, p_type, jsonb_build_array(
      jsonb_build_object('account', 'escrow', 'amount', -v_paid),
      jsonb_build_object('account', 'refunds_payable', 'user_id', b.client_id, 'amount', v_refund),
      jsonb_build_object('account', 'creative_available', 'user_id', b.creative_id, 'amount', (p_split ->> 'creative')::numeric),
      jsonb_build_object('account', 'platform_revenue', 'amount', (p_split ->> 'platform')::numeric)));
  end if;
  if v_refund > 0 then
    insert into public.refunds (booking_id, client_id, amount_usd, reason) values (b.id, b.client_id, v_refund, p_type);
    perform public.notify_admins('admin_refund_pending', jsonb_build_object('booking', b.code, 'amount', v_refund));
  end if;
  delete from public.availability_blocks where booking_id = b.id;
end $$;

create or replace function public.preview_cancellation(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = p_booking;
  if not found or auth.uid() not in (b.client_id, b.creative_id) then perform public.fail('NOT_FOUND'); end if;
  if b.status not in ('confirmed', 'paid_in_full') then perform public.fail('CANNOT_CANCEL'); end if;
  return public._cancellation_split(b, case when auth.uid() = b.creative_id then 'creative' else 'client' end);
end $$;

create or replace function public.cancel_booking(p_booking uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
  v_actor text;
  v_split jsonb;
  v_strikes int;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or auth.uid() not in (b.client_id, b.creative_id) then perform public.fail('NOT_FOUND'); end if;
  if b.status not in ('confirmed', 'paid_in_full') then perform public.fail('CANNOT_CANCEL'); end if;
  v_actor := case when auth.uid() = b.creative_id then 'creative' else 'client' end;
  v_split := public._cancellation_split(b, v_actor);
  perform public._apply_split(b, v_split, 'cancel_by_' || v_actor);

  update public.bookings set status = 'cancelled_by_' || v_actor, cancelled_at = now(), cancelled_by = auth.uid(),
    cancel_reason = left(p_reason, 300) where id = b.id;
  perform public.booking_event(b.id, 'cancelled', v_split || jsonb_build_object('by', v_actor));
  perform public.system_message(b.id, 'cancelled_by_' || v_actor);

  if v_actor = 'creative' then
    update public.profiles set strikes = strikes + 1 where id = b.creative_id returning strikes into v_strikes;
    insert into public.moderation_flags (user_id, source, excerpt, rule, action)
    values (b.creative_id, 'bookings', b.code, 'creative_cancelled', 'strike');
    perform public.notify(b.creative_id, 'strike_added', jsonb_build_object('strikes', v_strikes));
    perform public.apply_strike_suspension(b.creative_id);
    perform public.notify(b.client_id, 'cancelled_by_creative', jsonb_build_object('code', b.code, 'refund', v_split -> 'refund'), jsonb_build_object('route', '/booking/' || b.id));
  else
    perform public.notify(b.creative_id, 'cancelled_by_client', jsonb_build_object('code', b.code, 'amount', v_split -> 'creative'), jsonb_build_object('route', '/booking/' || b.id));
  end if;
  return v_split;
end $$;

-- ---------- disputes ----------

create or replace function public.open_dispute(p_booking uuid, p_reason text, p_description text) returns uuid
language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_id uuid;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.client_id <> auth.uid() then perform public.fail('NOT_FOUND'); end if;
  if b.status not in ('paid_in_full', 'awaiting_confirmation') then perform public.fail('INVALID_STATUS'); end if;
  if b.job_date > public.beirut_today() then perform public.fail('TOO_EARLY_TO_DISPUTE'); end if;
  if public.contains_contact_info(p_description) is not null then perform public.fail('CONTACT_INFO_BLOCKED'); end if;
  insert into public.disputes (booking_id, opened_by, reason, description, previous_status)
  values (b.id, auth.uid(), p_reason, p_description, b.status) returning id into v_id;
  update public.bookings set status = 'disputed' where id = b.id;
  perform public.booking_event(b.id, 'disputed', jsonb_build_object('reason', p_reason));
  perform public.system_message(b.id, 'dispute_opened');
  perform public.notify(b.creative_id, 'dispute_opened', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id || '/dispute'));
  perform public.notify_admins('admin_new_dispute', jsonb_build_object('booking', b.code));
  return v_id;
end $$;

create or replace function public.respond_dispute(p_dispute uuid, p_response text) returns void
language plpgsql security definer set search_path = public as $$
declare d public.disputes; b public.bookings;
begin
  select * into d from public.disputes where id = p_dispute for update;
  select * into b from public.bookings where id = d.booking_id;
  if not found or b.creative_id <> auth.uid() then perform public.fail('NOT_FOUND'); end if;
  if d.status <> 'open' then perform public.fail('INVALID_STATUS'); end if;
  if char_length(coalesce(p_response, '')) not between 10 and 1000 then perform public.fail('INVALID_TEXT'); end if;
  if public.contains_contact_info(p_response) is not null then perform public.fail('CONTACT_INFO_BLOCKED'); end if;
  update public.disputes set creative_response = p_response where id = d.id;
  perform public.booking_event(b.id, 'dispute_response');
end $$;

-- Admin: split what is held between client refund R and creative K (commission on K).
create or replace function public._split_held(b public.bookings, p_client_refund numeric, p_type text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_paid numeric := public.escrow_held(b.id);
  v_k numeric;
  v_c numeric;
  v_split jsonb;
begin
  if p_client_refund < 0 or p_client_refund > v_paid or p_client_refund <> round(p_client_refund, 2) then
    perform public.fail('INVALID_AMOUNT');
  end if;
  v_k := v_paid - p_client_refund;
  v_c := round(v_k * b.commission_rate, 2);
  v_split := jsonb_build_object('paid', v_paid, 'refund', p_client_refund, 'creative', v_k - v_c, 'platform', v_c);
  perform public._apply_split(b, v_split, p_type);
  return v_split;
end $$;

create or replace function public.resolve_dispute(p_dispute uuid, p_client_refund numeric, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.disputes; b public.bookings; v_split jsonb;
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  select * into d from public.disputes where id = p_dispute for update;
  if not found or d.status <> 'open' then perform public.fail('INVALID_STATUS'); end if;
  select * into b from public.bookings where id = d.booking_id for update;
  v_split := public._split_held(b, p_client_refund, 'dispute_resolution');
  update public.disputes set status = 'resolved', client_refund_usd = p_client_refund, admin_note = p_note,
    resolved_by = auth.uid(), resolved_at = now() where id = d.id;
  update public.bookings set status = 'resolved', completed_at = now(), completed_by = 'admin' where id = b.id;
  perform public.booking_event(b.id, 'dispute_resolved', v_split);
  perform public.system_message(b.id, 'dispute_resolved');
  perform public.notify(b.client_id, 'dispute_resolved', jsonb_build_object('code', b.code, 'refund', p_client_refund), jsonb_build_object('route', '/booking/' || b.id));
  perform public.notify(b.creative_id, 'dispute_resolved', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
  perform public.audit('resolve_dispute', 'disputes', d.id::text, v_split || jsonb_build_object('note', p_note));
  return v_split;
end $$;

-- ---------- reviews ----------

create or replace function public.leave_review(p_booking uuid, p_rating int, p_tags text[] default '{}', p_body text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_rule text; v_id uuid;
begin
  select * into b from public.bookings where id = p_booking;
  if not found or b.client_id <> auth.uid() then perform public.fail('NOT_FOUND'); end if;
  if b.status <> 'completed' then perform public.fail('INVALID_STATUS'); end if;
  if b.completed_at < now() - interval '30 days' then perform public.fail('REVIEW_WINDOW_CLOSED'); end if;
  if exists (select 1 from public.reviews where booking_id = b.id) then perform public.fail('ALREADY_REVIEWED'); end if;
  if p_rating not between 1 and 5 then perform public.fail('INVALID_RATING'); end if;
  if exists (select 1 from unnest(coalesce(p_tags, '{}')) t
             where t not in ('punctual', 'creative', 'professional', 'great_value', 'fast_delivery', 'friendly'))
     or coalesce(array_length(p_tags, 1), 0) > 3 then
    perform public.fail('INVALID_TAGS');
  end if;
  v_rule := public.contains_contact_info(p_body);
  if v_rule is not null then
    perform public.record_contact_violation(auth.uid(), 'reviews', p_body, v_rule);
    return jsonb_build_object('ok', false, 'error', 'CONTACT_INFO_BLOCKED');
  end if;
  insert into public.reviews (booking_id, client_id, creative_id, rating, tags, body)
  values (b.id, b.client_id, b.creative_id, p_rating, coalesce(p_tags, '{}'), left(coalesce(p_body, ''), 500))
  returning id into v_id;
  perform public.notify(b.creative_id, 'new_review', jsonb_build_object('rating', p_rating), jsonb_build_object('route', '/creative/' || b.creative_id));
  return jsonb_build_object('ok', true, 'review_id', v_id);
end $$;

create or replace function public.reply_review(p_review uuid, p_reply text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare rv public.reviews; v_rule text;
begin
  select * into rv from public.reviews where id = p_review for update;
  if not found or rv.creative_id <> auth.uid() then perform public.fail('NOT_FOUND'); end if;
  if rv.creative_reply is not null then perform public.fail('ALREADY_REPLIED'); end if;
  v_rule := public.contains_contact_info(p_reply);
  if v_rule is not null then
    perform public.record_contact_violation(auth.uid(), 'reviews', p_reply, v_rule);
    return jsonb_build_object('ok', false, 'error', 'CONTACT_INFO_BLOCKED');
  end if;
  update public.reviews set creative_reply = left(p_reply, 500) where id = rv.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.refresh_rating() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.creative_profiles c set
    rating_avg = coalesce((select round(avg(rating)::numeric, 2) from public.reviews where creative_id = new.creative_id), 0),
    rating_count = (select count(*) from public.reviews where creative_id = new.creative_id)
  where c.user_id = new.creative_id;
  return null;
end $$;
create trigger reviews_rating after insert on public.reviews for each row execute function public.refresh_rating();

-- ---------- scheduled jobs (pg_cron) ----------

create or replace function public.job_expire_requests() returns int
language plpgsql security definer set search_path = public as $$
declare v int := 0; r record;
begin
  for r in update public.quote_requests set status = 'expired' where status = 'pending' and expires_at < now()
           returning client_id loop
    perform public.notify(r.client_id, 'request_expired', '{}', jsonb_build_object('route', '/bookings'));
    v := v + 1;
  end loop;
  return v;
end $$;

create or replace function public.job_expire_quotes() returns int
language plpgsql security definer set search_path = public as $$
declare v int := 0; q record;
begin
  for q in update public.quotes set status = 'expired'
           where status = 'sent' and valid_until < now()
             and not exists (select 1 from public.bookings b where b.quote_id = quotes.id and b.status = 'awaiting_deposit')
           returning request_id, creative_id loop
    update public.quote_requests set status = 'expired' where id = q.request_id and status = 'quoted';
    perform public.notify(q.creative_id, 'quote_expired', '{}', jsonb_build_object('route', '/requests'));
    v := v + 1;
  end loop;
  return v;
end $$;

create or replace function public.job_notify_expiring() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id, creative_id from public.quote_requests
           where status = 'pending' and expires_at between now() + interval '5 hours 50 minutes' and now() + interval '6 hours' loop
    perform public.notify(r.creative_id, 'request_expiring', '{}', jsonb_build_object('route', '/requests/' || r.id));
  end loop;
  for r in select id, client_id from public.quotes
           where status = 'sent' and valid_until between now() + interval '5 hours 50 minutes' and now() + interval '6 hours' loop
    perform public.notify(r.client_id, 'quote_expiring', '{}', jsonb_build_object('route', '/quote/' || r.id));
  end loop;
end $$;

create or replace function public.job_expire_unpaid_deposits() returns int
language plpgsql security definer set search_path = public as $$
declare v int := 0; p record;
begin
  for p in select pay.id from public.payments pay join public.bookings b on b.id = pay.booking_id
           where pay.status = 'pending' and pay.kind = 'deposit' and b.status = 'awaiting_deposit'
             and pay.created_at < now() - make_interval(mins => public.setting_num('deposit_payment_window_minutes')::int) loop
    perform public._fail_payment(p.id, 'expired');
    v := v + 1;
  end loop;
  return v;
end $$;

-- Reminders at 7 days, 2 days and on the due date (run hourly; sends at the 09:00 Beirut run).
create or replace function public.job_send_balance_reminders() returns void
language plpgsql security definer set search_path = public as $$
declare b record;
begin
  if extract(hour from now() at time zone 'Asia/Beirut') <> 9 then return; end if;
  for b in select * from public.bookings where status = 'confirmed'
           and balance_due_date - public.beirut_today() in (7, 2, 0) loop
    perform public.notify(b.client_id, 'balance_reminder',
      jsonb_build_object('amount', b.balance_usd, 'due', b.balance_due_date, 'days', b.balance_due_date - public.beirut_today()),
      jsonb_build_object('route', '/booking/' || b.id));
  end loop;
end $$;

-- At 00:05 Beirut: bookings whose balance due date has ended without payment.
create or replace function public.job_cancel_unpaid_balances() returns int
language plpgsql security definer set search_path = public as $$
declare v int := 0; b public.bookings; v_split jsonb;
begin
  for b in select * from public.bookings where status = 'confirmed' and balance_due_date < public.beirut_today() for update loop
    v_split := public._cancellation_split(b, 'client');
    v_split := jsonb_set(v_split, '{policy}', '"unpaid_balance"');
    perform public._apply_split(b, v_split, 'cancel_unpaid_balance');
    update public.bookings set status = 'cancelled_unpaid_balance', cancelled_at = now(), cancel_reason = 'balance_unpaid' where id = b.id;
    perform public.booking_event(b.id, 'cancelled', v_split || jsonb_build_object('by', 'system'));
    perform public.system_message(b.id, 'cancelled_unpaid_balance');
    perform public.notify(b.client_id, 'cancelled_unpaid_balance', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
    perform public.notify(b.creative_id, 'cancelled_unpaid_balance', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
    v := v + 1;
  end loop;
  return v;
end $$;

-- On-site jobs are "done" once event start + hours has passed.
create or replace function public.job_mark_onsite_done() returns int
language plpgsql security definer set search_path = public as $$
declare v int := 0; b record;
begin
  for b in update public.bookings set status = 'awaiting_confirmation',
             done_at = public.beirut_ts(job_date, start_time) + make_interval(hours => coalesce(hours, 1)),
             auto_confirm_at = public.beirut_ts(job_date, start_time) + make_interval(hours => coalesce(hours, 1))
                               + make_interval(hours => public.setting_num('auto_confirm_hours')::int)
           where status = 'paid_in_full' and work_mode = 'on_site'
             and public.beirut_ts(job_date, start_time) + make_interval(hours => coalesce(hours, 1)) < now()
           returning id, client_id, code loop
    perform public.booking_event(b.id, 'job_done');
    perform public.notify(b.client_id, 'please_confirm', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
    v := v + 1;
  end loop;
  return v;
end $$;

create or replace function public.job_auto_confirm() returns int
language plpgsql security definer set search_path = public as $$
declare v int := 0; b record;
begin
  for b in select id from public.bookings where status = 'awaiting_confirmation' and auto_confirm_at < now() loop
    perform public._complete_booking(b.id, 'auto');
    v := v + 1;
  end loop;
  -- reminder 24 h before auto-confirm
  for b in select id, client_id, code from public.bookings where status = 'awaiting_confirmation'
           and auto_confirm_at between now() + interval '23 hours 50 minutes' and now() + interval '24 hours' loop
    perform public.notify(b.client_id, 'please_confirm', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
  end loop;
  return v;
end $$;

create or replace function public.job_recompute_creative_stats() returns void
language sql security definer set search_path = public as $$
  update public.creative_profiles c set median_reply_minutes = s.median
  from (
    select creative_id, (percentile_cont(0.5) within group (order by mins))::int as median
    from (select creative_id, extract(epoch from (first_reply_at - created_at)) / 60 as mins,
                 row_number() over (partition by creative_id order by created_at desc) as rn
          from public.quote_requests where first_reply_at is not null) x
    where rn <= 20 group by creative_id
  ) s where s.creative_id = c.user_id
$$;

create or replace function public.job_notify_job_tomorrow() returns void
language plpgsql security definer set search_path = public as $$
declare b record;
begin
  if extract(hour from now() at time zone 'Asia/Beirut') <> 18 then return; end if;
  for b in select * from public.bookings where status in ('paid_in_full', 'confirmed') and job_date = public.beirut_today() + 1 loop
    perform public.notify(b.client_id, 'job_tomorrow', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
    perform public.notify(b.creative_id, 'job_tomorrow', jsonb_build_object('code', b.code), jsonb_build_object('route', '/booking/' || b.id));
  end loop;
end $$;

-- ---------- grants ----------

revoke all on function public._complete_booking(uuid, text), public._cancellation_split(public.bookings, text),
  public._apply_split(public.bookings, jsonb, text), public._split_held(public.bookings, numeric, text),
  public.job_expire_requests(), public.job_expire_quotes(), public.job_notify_expiring(), public.job_expire_unpaid_deposits(),
  public.job_send_balance_reminders(), public.job_cancel_unpaid_balances(), public.job_mark_onsite_done(),
  public.job_auto_confirm(), public.job_recompute_creative_stats(), public.job_notify_job_tomorrow()
  from public, anon, authenticated;
revoke all on function public.mark_delivered(uuid), public.confirm_booking(uuid), public.preview_cancellation(uuid),
  public.cancel_booking(uuid, text), public.open_dispute(uuid, text, text), public.respond_dispute(uuid, text),
  public.resolve_dispute(uuid, numeric, text), public.leave_review(uuid, int, text[], text), public.reply_review(uuid, text)
  from public, anon;
grant execute on function public.mark_delivered(uuid), public.confirm_booking(uuid), public.preview_cancellation(uuid),
  public.cancel_booking(uuid, text), public.open_dispute(uuid, text, text), public.respond_dispute(uuid, text),
  public.resolve_dispute(uuid, numeric, text), public.leave_review(uuid, int, text[], text), public.reply_review(uuid, text)
  to authenticated;
