-- Users, creatives, portfolio, packages, favorites, notifications, audit log.

-- ---------- profiles ----------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('client', 'creative')),
  full_name text not null default '',
  avatar_path text,
  governorate_id text references public.governorates(id),
  city_id text references public.cities(id),
  locale text not null default 'en' check (locale in ('en', 'ar')),
  is_admin boolean not null default false,
  status text not null default 'active' check (status in ('active', 'suspended', 'banned', 'deleted')),
  strikes int not null default 0 check (strikes >= 0),
  onboarded_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- True when the caller is an active (not suspended/banned) user.
create or replace function public.is_active_user(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = p_user and status = 'active')
$$;

alter table public.profiles enable row level security;
create policy "own profile readable" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "own profile editable" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- Non-admin users may not change protected columns. SECURITY DEFINER functions
-- run as the owner (current_user <> 'authenticated'), so server logic can.
create or replace function public.protect_profile_columns() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if new.is_admin is distinct from old.is_admin
       or new.status is distinct from old.status
       or new.strikes is distinct from old.strikes
       or new.onboarded_at is distinct from old.onboarded_at
       or new.is_demo is distinct from old.is_demo
       or (new.role is distinct from old.role and old.onboarded_at is not null) then
      perform public.fail('PROTECTED_FIELD');
    end if;
  end if;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- Public view: clients appear as "First L.", creatives with full name.
create view public.public_profiles as
  select p.id, p.role,
    case when p.role = 'client'
      then split_part(trim(p.full_name), ' ', 1)
        || coalesce(' ' || nullif(left(split_part(trim(p.full_name), ' ', 2), 1), '') || '.', '')
      else p.full_name end as display_name,
    p.avatar_path, p.status, p.created_at
  from public.profiles p;
grant select on public.public_profiles to authenticated;

-- ---------- private contact details ----------

create table public.private_contacts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  phone_e164 text check (phone_e164 is null or phone_e164 ~ '^\+961[0-9]{7,8}$'),
  whish_phone_e164 text check (whish_phone_e164 is null or whish_phone_e164 ~ '^\+961[0-9]{7,8}$'),
  updated_at timestamptz not null default now()
);

-- True when the caller and p_target share a booking whose contact is unlocked.
-- plpgsql so it can reference bookings, which is created in a later migration.
create or replace function public.can_view_contact(p_target uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return exists (
    select 1 from public.bookings b
    where b.contact_unlocked_at is not null
      and ((b.client_id = auth.uid() and b.creative_id = p_target)
        or (b.creative_id = auth.uid() and b.client_id = p_target)));
end $$;

alter table public.private_contacts enable row level security;
create policy "contact readable by owner, admin, unlocked party" on public.private_contacts for select
  using (user_id = auth.uid() or public.is_admin() or public.can_view_contact(user_id));
create policy "contact insert by owner" on public.private_contacts for insert with check (user_id = auth.uid());
create policy "contact update by owner" on public.private_contacts for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.push_tokens (
  user_id uuid not null references public.profiles(id) on delete cascade,
  token text not null,
  platform text not null check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);
alter table public.push_tokens enable row level security;
create policy "own push tokens" on public.push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- sign-up: create profile from metadata ----------

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role text := case when m ->> 'role' = 'creative' then 'creative' else 'client' end;
  v_phone text := nullif(m ->> 'phone', '');
begin
  insert into public.profiles (id, role, full_name, locale, is_demo)
  values (new.id, v_role, left(coalesce(m ->> 'full_name', ''), 80),
          case when m ->> 'locale' = 'ar' then 'ar' else 'en' end,
          coalesce((m ->> 'demo')::boolean, false));
  insert into public.private_contacts (user_id, phone_e164)
  values (new.id, case when v_phone ~ '^\+961[0-9]{7,8}$' then v_phone else null end);
  if v_role = 'creative' then
    insert into public.creative_profiles (user_id) values (new.id);
  end if;
  return new;
end $$;

-- ---------- creatives ----------

create table public.creative_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  headline text not null default '' check (char_length(headline) <= 80),
  bio text not null default '' check (char_length(bio) <= 1000),
  base_city_id text references public.cities(id),
  service_governorate_ids text[] not null default '{}',
  travels boolean not null default false,
  years_experience int check (years_experience between 0 and 60),
  languages text[] not null default '{}',
  starting_price_usd numeric(12,2),
  one_job_per_day boolean not null default true,
  accepting_requests boolean not null default true,
  verification_status text not null default 'draft'
    check (verification_status in ('draft', 'pending', 'approved', 'rejected')),
  rejection_reason text,
  submitted_at timestamptz,
  verified_at timestamptz,
  rating_avg numeric(3,2) not null default 0,
  rating_count int not null default 0,
  jobs_done int not null default 0,
  median_reply_minutes int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.protect_creative_columns() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if new.verification_status is distinct from old.verification_status
       or new.rejection_reason is distinct from old.rejection_reason
       or new.submitted_at is distinct from old.submitted_at
       or new.verified_at is distinct from old.verified_at
       or new.rating_avg is distinct from old.rating_avg
       or new.rating_count is distinct from old.rating_count
       or new.jobs_done is distinct from old.jobs_done
       or new.median_reply_minutes is distinct from old.median_reply_minutes
       or new.starting_price_usd is distinct from old.starting_price_usd then
      perform public.fail('PROTECTED_FIELD');
    end if;
  end if;
  return new;
end $$;
create trigger creative_profiles_protect before update on public.creative_profiles
  for each row execute function public.protect_creative_columns();

-- Visible creative: approved and owner not suspended.
create or replace function public.is_visible_creative(p_creative uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.creative_profiles c join public.profiles p on p.id = c.user_id
    where c.user_id = p_creative and c.verification_status = 'approved' and p.status = 'active')
$$;

alter table public.creative_profiles enable row level security;
create policy "creative readable" on public.creative_profiles for select
  using (user_id = auth.uid() or public.is_admin() or verification_status = 'approved');
create policy "creative editable by owner" on public.creative_profiles for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.creative_categories (
  creative_id uuid not null references public.creative_profiles(user_id) on delete cascade,
  category_id text not null references public.categories(id),
  sort int not null default 0,
  primary key (creative_id, category_id)
);
create or replace function public.limit_categories() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.creative_categories where creative_id = new.creative_id) >= 3 then
    perform public.fail('MAX_3_CATEGORIES');
  end if;
  return new;
end $$;
create trigger creative_categories_limit before insert on public.creative_categories
  for each row execute function public.limit_categories();
alter table public.creative_categories enable row level security;
create policy "categories readable" on public.creative_categories for select
  using (creative_id = auth.uid() or public.is_admin() or public.is_visible_creative(creative_id));
create policy "categories by owner" on public.creative_categories for insert with check (creative_id = auth.uid());
create policy "categories delete by owner" on public.creative_categories for delete using (creative_id = auth.uid());

create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null references public.creative_profiles(user_id) on delete cascade,
  storage_path text not null,
  caption text not null default '' check (char_length(caption) <= 140),
  width int, height int,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.portfolio_items (creative_id, sort);
alter table public.portfolio_items enable row level security;
create policy "portfolio readable" on public.portfolio_items for select
  using (creative_id = auth.uid() or public.is_admin() or public.is_visible_creative(creative_id));
create policy "portfolio by owner" on public.portfolio_items for all
  using (creative_id = auth.uid()) with check (creative_id = auth.uid());

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null references public.creative_profiles(user_id) on delete cascade,
  category_id text not null references public.categories(id),
  title text not null check (char_length(title) <= 60),
  description text not null default '' check (char_length(description) <= 300),
  price_usd numeric(12,2) not null check (price_usd > 0),
  hours int check (hours between 1 and 24),
  deliverables text[] not null default '{}',
  is_active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.packages (creative_id);
alter table public.packages enable row level security;
create policy "packages readable" on public.packages for select
  using (creative_id = auth.uid() or public.is_admin() or public.is_visible_creative(creative_id));
create policy "packages by owner" on public.packages for all
  using (creative_id = auth.uid()) with check (creative_id = auth.uid());

-- Starting price = cheapest active package (kept by trigger, not editable by users).
create or replace function public.refresh_starting_price() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_creative uuid := coalesce(new.creative_id, old.creative_id);
begin
  update public.creative_profiles set starting_price_usd =
    (select min(price_usd) from public.packages where creative_id = v_creative and is_active)
  where user_id = v_creative;
  return null;
end $$;
create trigger packages_starting_price after insert or update or delete on public.packages
  for each row execute function public.refresh_starting_price();

create table public.verification_documents (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null references public.creative_profiles(user_id) on delete cascade,
  kind text not null check (kind in ('id_front', 'id_back', 'selfie')),
  storage_path text not null,
  created_at timestamptz not null default now()
);
alter table public.verification_documents enable row level security;
create policy "docs readable by owner/admin" on public.verification_documents for select
  using (creative_id = auth.uid() or public.is_admin());
create policy "docs insert by owner" on public.verification_documents for insert with check (creative_id = auth.uid());
create policy "docs delete by owner while not approved" on public.verification_documents for delete
  using (creative_id = auth.uid());

create table public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null references public.creative_profiles(user_id) on delete cascade,
  date date not null,
  source text not null check (source in ('manual', 'booking')),
  booking_id uuid,
  created_at timestamptz not null default now()
);
create unique index availability_manual_unique on public.availability_blocks (creative_id, date) where source = 'manual';
create unique index availability_booking_unique on public.availability_blocks (booking_id) where source = 'booking';
create index on public.availability_blocks (creative_id, date);
alter table public.availability_blocks enable row level security;
create policy "blocks readable" on public.availability_blocks for select
  using (creative_id = auth.uid() or public.is_admin() or public.is_visible_creative(creative_id));
create policy "manual blocks by owner" on public.availability_blocks for insert
  with check (creative_id = auth.uid() and source = 'manual' and booking_id is null);
create policy "manual blocks delete by owner" on public.availability_blocks for delete
  using (creative_id = auth.uid() and source = 'manual');

create table public.favorites (
  client_id uuid not null references public.profiles(id) on delete cascade,
  creative_id uuid not null references public.creative_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (client_id, creative_id)
);
alter table public.favorites enable row level security;
create policy "own favorites" on public.favorites for all using (client_id = auth.uid()) with check (client_id = auth.uid());

-- ---------- notifications & audit ----------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title_key text not null,
  body_key text not null,
  params jsonb not null default '{}'::jsonb,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "own notifications" on public.notifications for select using (user_id = auth.uid());

create or replace function public.notify(p_user uuid, p_type text, p_params jsonb default '{}', p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, type, title_key, body_key, params, data)
  values (p_user, p_type, 'notif.' || p_type || '.title', 'notif.' || p_type || '.body', p_params, p_data)
$$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null) returns void
language sql security definer set search_path = public as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids))
$$;

create table public.audit_log (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
create policy "audit readable by admin" on public.audit_log for select using (public.is_admin());

create or replace function public.audit(p_action text, p_entity text, p_entity_id text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log (actor_id, action, entity, entity_id, data) values (auth.uid(), p_action, p_entity, p_entity_id, p_data)
$$;

-- Notify every admin (used for verification, disputes, payouts).
create or replace function public.notify_admins(p_type text, p_params jsonb default '{}', p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, type, title_key, body_key, params, data)
  select id, p_type, 'notif.' || p_type || '.title', 'notif.' || p_type || '.body', p_params, p_data
  from public.profiles where is_admin
$$;

-- ---------- onboarding ----------

create or replace function public.finish_client_onboarding(p_governorate text, p_city text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then perform public.fail('NOT_SIGNED_IN'); end if;
  if not exists (select 1 from public.cities where id = p_city and governorate_id = p_governorate) then
    perform public.fail('INVALID_AREA');
  end if;
  update public.profiles set governorate_id = p_governorate, city_id = p_city,
    onboarded_at = coalesce(onboarded_at, now())
  where id = auth.uid();
end $$;

-- Checks every verification requirement server-side; returns what's missing.
create or replace function public.submit_for_review() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  c public.creative_profiles;
  v_missing text[] := '{}';
  v_cat record;
begin
  select * into c from public.creative_profiles where user_id = v_uid for update;
  if not found then perform public.fail('NOT_A_CREATIVE'); end if;
  if c.verification_status = 'approved' then return jsonb_build_object('ok', true, 'missing', '[]'::jsonb); end if;

  if length(trim(c.headline)) < 3 then v_missing := v_missing || 'headline'::text; end if;
  if length(trim(c.bio)) < 20 then v_missing := v_missing || 'bio'::text; end if;
  if not exists (select 1 from public.creative_categories where creative_id = v_uid) then v_missing := v_missing || 'categories'::text; end if;
  if c.base_city_id is null then v_missing := v_missing || 'base_city'::text; end if;
  if coalesce(array_length(c.service_governorate_ids, 1), 0) = 0 then v_missing := v_missing || 'service_areas'::text; end if;
  if (select count(*) from public.portfolio_items where creative_id = v_uid) < 6 then v_missing := v_missing || 'portfolio'::text; end if;
  for v_cat in select category_id from public.creative_categories where creative_id = v_uid loop
    if not exists (select 1 from public.packages where creative_id = v_uid and category_id = v_cat.category_id and is_active) then
      v_missing := v_missing || ('package:' || v_cat.category_id)::text;
    end if;
  end loop;
  if not exists (select 1 from public.private_contacts where user_id = v_uid and whish_phone_e164 is not null) then
    v_missing := v_missing || 'whish_phone'::text;
  end if;
  if (select count(distinct kind) from public.verification_documents where creative_id = v_uid) < 3 then
    v_missing := v_missing || 'documents'::text;
  end if;

  if array_length(v_missing, 1) > 0 then
    return jsonb_build_object('ok', false, 'missing', to_jsonb(v_missing));
  end if;

  update public.creative_profiles set verification_status = 'pending', rejection_reason = null, submitted_at = now()
  where user_id = v_uid;
  update public.profiles set onboarded_at = coalesce(onboarded_at, now()) where id = v_uid;
  perform public.notify_admins('admin_new_verification', jsonb_build_object('creative_id', v_uid));
  return jsonb_build_object('ok', true, 'missing', '[]'::jsonb);
end $$;

-- ---------- grants ----------

revoke all on function public.notify(uuid, text, jsonb, jsonb), public.notify_admins(text, jsonb, jsonb),
  public.audit(text, text, text, jsonb), public.handle_new_user() from public, anon, authenticated;
revoke all on function public.finish_client_onboarding(text, text), public.submit_for_review(),
  public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.finish_client_onboarding(text, text), public.submit_for_review(),
  public.mark_notifications_read(uuid[]) to authenticated;
