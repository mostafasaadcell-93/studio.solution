-- Reference data (seeded from data/*.json), platform settings, shared helpers.

create table public.governorates (
  id text primary key,
  name_en text not null,
  name_ar text not null,
  sort int not null default 0
);

create table public.cities (
  id text primary key,
  governorate_id text not null references public.governorates(id),
  name_en text not null,
  name_ar text not null,
  sort int not null default 0
);
create index on public.cities (governorate_id);

create table public.categories (
  id text primary key,
  name_en text not null,
  short_en text not null,
  name_ar text not null,
  short_ar text not null,
  icon text not null,
  work_mode text not null check (work_mode in ('on_site', 'remote')),
  sort int not null default 0
);

create table public.preset_questions (
  id text primary key,
  category_id text not null references public.categories(id),
  text_en text not null,
  text_ar text not null,
  sort int not null default 0
);

create table public.event_types (
  id text primary key, name_en text not null, name_ar text not null, sort int not null default 0
);

create table public.project_types (
  id text primary key, name_en text not null, name_ar text not null, sort int not null default 0
);

create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table public.governorates enable row level security;
alter table public.cities enable row level security;
alter table public.categories enable row level security;
alter table public.preset_questions enable row level security;
alter table public.event_types enable row level security;
alter table public.project_types enable row level security;
alter table public.platform_settings enable row level security;

create policy "reference is public" on public.governorates for select using (true);
create policy "reference is public" on public.cities for select using (true);
create policy "reference is public" on public.categories for select using (true);
create policy "reference is public" on public.preset_questions for select using (true);
create policy "reference is public" on public.event_types for select using (true);
create policy "reference is public" on public.project_types for select using (true);
create policy "settings readable when signed in" on public.platform_settings for select to authenticated using (true);
-- Writes to settings only through update_setting() (admin).

insert into public.platform_settings (key, value) values
  ('commission_rate', '0.10'),
  ('repeat_commission_rate', '0.05'),
  ('deposit_rate', '0.30'),
  ('balance_due_days_before', '3'),
  ('auto_confirm_hours', '72'),
  ('free_cancel_days_before', '14'),
  ('cancel_fee_rate', '0.05'),
  ('request_expiry_hours', '48'),
  ('max_open_requests', '5'),
  ('deposit_payment_window_minutes', '60'),
  ('min_payout_usd', '20'),
  ('strikes_to_suspend', '3'),
  -- 'mock' until Whish credentials exist. Mock payments are refused when allow_mock_payments is false.
  ('payment_provider', '"mock"'),
  ('allow_mock_payments', 'true')
on conflict (key) do nothing;

-- ---------- helpers ----------

create or replace function public.setting_num(p_key text) returns numeric
language sql stable security definer set search_path = public as $$
  select (value #>> '{}')::numeric from public.platform_settings where key = p_key
$$;

create or replace function public.setting_text(p_key text) returns text
language sql stable security definer set search_path = public as $$
  select value #>> '{}' from public.platform_settings where key = p_key
$$;

-- "Today" and "now" in Beirut — every date rule uses these.
create or replace function public.beirut_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Beirut')::date $$;

-- A Beirut wall-clock date+time as a real timestamptz.
create or replace function public.beirut_ts(p_date date, p_time time) returns timestamptz
language sql immutable as $$ select (p_date + coalesce(p_time, '00:00'::time)) at time zone 'Asia/Beirut' $$;

-- Raise a machine-readable error code the app maps to a translated message.
create or replace function public.fail(p_code text) returns void
language plpgsql as $$ begin raise exception '%', p_code using errcode = 'P0001'; end $$;

revoke all on function public.setting_num(text), public.setting_text(text) from public, anon;
grant execute on function public.setting_num(text), public.setting_text(text) to authenticated, service_role;
