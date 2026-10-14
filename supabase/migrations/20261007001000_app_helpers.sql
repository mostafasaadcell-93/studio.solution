-- Read helpers for the app: conversations list, unread badges, mark chat read.

create or replace function public.mark_chat_read(p_booking uuid) returns void
language sql security definer set search_path = public as $$
  update public.messages set read_at = now()
  where booking_id = p_booking and read_at is null and sender_id is distinct from auth.uid()
    and public.is_chat_party(p_booking::text)
$$;

create or replace function public.my_conversations()
returns table (booking_id uuid, code text, other_id uuid, other_name text, other_avatar text, job_date date,
  category_id text, status text, last_body text, last_kind text, last_system_key text, last_sender uuid, last_at timestamptz, unread bigint)
language sql stable security definer set search_path = public as $$
  select b.id, b.code,
    case when b.client_id = auth.uid() then b.creative_id else b.client_id end as other_id,
    pp.display_name, pp.avatar_path, b.job_date, b.category_id, b.status,
    m.body, m.kind, m.system_key, m.sender_id, coalesce(m.created_at, b.contact_unlocked_at),
    (select count(*) from public.messages u where u.booking_id = b.id and u.read_at is null
       and u.sender_id is not null and u.sender_id <> auth.uid())
  from public.bookings b
  join public.public_profiles pp on pp.id = case when b.client_id = auth.uid() then b.creative_id else b.client_id end
  left join lateral (select * from public.messages x where x.booking_id = b.id order by x.created_at desc limit 1) m on true
  where b.contact_unlocked_at is not null and auth.uid() in (b.client_id, b.creative_id)
  order by coalesce(m.created_at, b.contact_unlocked_at) desc
$$;

create or replace function public.my_badges() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'unread_messages', (select count(*) from public.messages m join public.bookings b on b.id = m.booking_id
        where auth.uid() in (b.client_id, b.creative_id) and m.read_at is null and m.sender_id is not null and m.sender_id <> auth.uid()),
    'new_requests', (select count(*) from public.quote_requests where creative_id = auth.uid() and status = 'pending' and expires_at > now()),
    'quotes_to_review', (select count(*) from public.quotes where client_id = auth.uid() and status = 'sent' and valid_until > now()),
    'balance_due', (select count(*) from public.bookings where client_id = auth.uid() and status = 'confirmed'
        and balance_due_date - public.beirut_today() <= 7),
    'to_confirm', (select count(*) from public.bookings where client_id = auth.uid() and status = 'awaiting_confirmation'),
    'notifications', (select count(*) from public.notifications where user_id = auth.uid() and read_at is null))
$$;

-- Client names for a creative (and vice versa) shown in lists: only for people you deal with.
create or replace function public.people(p_ids uuid[])
returns table (id uuid, display_name text, avatar_path text, role text)
language sql stable security definer set search_path = public as $$
  select pp.id, pp.display_name, pp.avatar_path, pp.role from public.public_profiles pp
  where pp.id = any(p_ids) and (pp.role = 'creative' or pp.id = auth.uid() or public.is_admin()
    or exists (select 1 from public.quote_requests r where r.client_id = pp.id and r.creative_id = auth.uid())
    or exists (select 1 from public.reviews rv where rv.client_id = pp.id))
$$;

-- Client stats a creative sees on a request ("Member since 2026 · 2 bookings").
create or replace function public.client_summary(p_client uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or exists (select 1 from public.quote_requests where client_id = p_client and creative_id = auth.uid())) then
    perform public.fail('NOT_FOUND');
  end if;
  return jsonb_build_object(
    'member_since', (select created_at from public.profiles where id = p_client),
    'bookings', (select count(*) from public.bookings where client_id = p_client and status = 'completed'),
    'with_me', (select count(*) from public.bookings where client_id = p_client and creative_id = auth.uid() and status = 'completed'));
end $$;

revoke all on function public.mark_chat_read(uuid), public.my_conversations(), public.my_badges(), public.people(uuid[]),
  public.client_summary(uuid) from public, anon;
grant execute on function public.mark_chat_read(uuid), public.my_conversations(), public.my_badges(), public.people(uuid[]),
  public.client_summary(uuid) to authenticated;

-- public_profiles is a definer view on purpose (names/avatars are public). Not readable by anon.
revoke all on public.public_profiles from anon;
