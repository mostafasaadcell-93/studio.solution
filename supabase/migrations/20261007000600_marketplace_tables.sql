-- Requests, quotes, bookings, payments, ledger, refunds, payouts, disputes, messages, reviews.
-- Nobody writes these tables directly (except chat messages); all changes go through functions.

create table public.quote_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id),
  creative_id uuid not null references public.creative_profiles(user_id),
  category_id text not null references public.categories(id),
  work_mode text not null check (work_mode in ('on_site', 'remote')),
  event_type_id text references public.event_types(id),
  project_type_id text references public.project_types(id),
  job_date date not null,
  start_time time,
  hours int check (hours between 1 and 24),
  governorate_id text references public.governorates(id),
  city_id text references public.cities(id),
  deliverables jsonb,
  package_id uuid references public.packages(id),
  budget_min_usd numeric(12,2),
  budget_max_usd numeric(12,2),
  question_ids text[] not null default '{}',
  status text not null default 'pending'
    check (status in ('pending', 'quoted', 'booked', 'declined', 'expired', 'cancelled', 'date_unavailable')),
  decline_reason text,
  expires_at timestamptz not null,
  first_reply_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.quote_requests (creative_id, status);
create index on public.quote_requests (client_id, status);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.quote_requests(id),
  creative_id uuid not null references public.creative_profiles(user_id),
  client_id uuid not null references public.profiles(id),
  price_usd numeric(12,2) not null check (price_usd >= 10),
  commission_rate numeric(5,4) not null,
  question_answers jsonb not null default '{}'::jsonb,
  included_items text[] not null default '{}',
  delivery_days int check (delivery_days between 0 and 180),
  note varchar(200) not null default '',
  valid_until timestamptz not null,
  status text not null default 'sent' check (status in ('sent', 'accepted', 'declined', 'expired', 'withdrawn')),
  created_at timestamptz not null default now()
);
create unique index quotes_one_active_per_request on public.quotes (request_id) where status in ('sent', 'accepted');

create sequence public.booking_code_seq start 2401;

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('CH-' || nextval('public.booking_code_seq')),
  quote_id uuid not null references public.quotes(id),
  request_id uuid not null references public.quote_requests(id),
  client_id uuid not null references public.profiles(id),
  creative_id uuid not null references public.creative_profiles(user_id),
  category_id text not null references public.categories(id),
  work_mode text not null,
  event_type_id text,
  project_type_id text,
  job_date date not null,
  start_time time,
  hours int,
  city_id text references public.cities(id),
  price_usd numeric(12,2) not null,
  deposit_usd numeric(12,2) not null,
  balance_usd numeric(12,2) not null,
  commission_rate numeric(5,4) not null,
  commission_usd numeric(12,2) not null,
  creative_share_usd numeric(12,2) not null,
  balance_due_date date not null,
  status text not null check (status in ('awaiting_deposit', 'confirmed', 'paid_in_full', 'awaiting_confirmation',
    'completed', 'disputed', 'resolved', 'cancelled_by_client', 'cancelled_by_creative', 'cancelled_by_admin',
    'cancelled_unpaid_balance', 'expired_unpaid_deposit')),
  contact_unlocked_at timestamptz,
  delivered_at timestamptz,
  done_at timestamptz,
  auto_confirm_at timestamptz,
  completed_at timestamptz,
  completed_by text check (completed_by in ('client', 'auto', 'admin')),
  cancelled_at timestamptz,
  cancelled_by uuid,
  cancel_reason text,
  created_at timestamptz not null default now(),
  check (deposit_usd + balance_usd = price_usd),
  check (commission_usd + creative_share_usd = price_usd)
);
create index on public.bookings (client_id, status);
create index on public.bookings (creative_id, status);
create index on public.bookings (status, job_date);

create table public.booking_events (
  id bigserial primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  type text not null,
  actor_id uuid,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.booking_events (booking_id, id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id),
  kind text not null check (kind in ('deposit', 'balance')),
  amount_usd numeric(12,2) not null check (amount_usd > 0),
  provider text not null check (provider in ('mock', 'whish')),
  provider_ref text unique,
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'expired')),
  raw jsonb,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index on public.payments (booking_id);
create unique index payments_one_success_per_kind on public.payments (booking_id, kind) where status = 'succeeded';

create table public.ledger_entries (
  id bigserial primary key,
  txn_id uuid not null,
  booking_id uuid references public.bookings(id),
  account text not null check (account in ('external', 'escrow', 'creative_available', 'payouts_pending',
    'platform_revenue', 'refunds_payable')),
  user_id uuid references public.profiles(id),
  amount_usd numeric(12,2) not null check (amount_usd <> 0),
  entry_type text not null,
  created_at timestamptz not null default now(),
  created_by uuid
);
create index on public.ledger_entries (txn_id);
create index on public.ledger_entries (account, user_id);
create index on public.ledger_entries (booking_id);

-- Every transaction must balance to zero (checked at commit).
create or replace function public.check_txn_balanced() returns trigger
language plpgsql as $$
declare v_sum numeric;
begin
  select coalesce(sum(amount_usd), 0) into v_sum from public.ledger_entries where txn_id = new.txn_id;
  if v_sum <> 0 then raise exception 'LEDGER_UNBALANCED txn % sums to %', new.txn_id, v_sum; end if;
  return null;
end $$;
create constraint trigger ledger_balanced after insert on public.ledger_entries
  deferrable initially deferred for each row execute function public.check_txn_balanced();

create or replace function public.forbid_ledger_changes() returns trigger language plpgsql as $$
begin raise exception 'LEDGER_IS_APPEND_ONLY'; end $$;
create trigger ledger_append_only before update or delete on public.ledger_entries
  for each row execute function public.forbid_ledger_changes();

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id),
  client_id uuid not null references public.profiles(id),
  amount_usd numeric(12,2) not null check (amount_usd > 0),
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'sent')),
  whish_reference text,
  processed_by uuid,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.payout_requests (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null references public.creative_profiles(user_id),
  amount_usd numeric(12,2) not null check (amount_usd > 0),
  whish_phone_e164 text not null,
  status text not null default 'requested' check (status in ('requested', 'sent', 'rejected')),
  whish_reference text,
  reject_reason text,
  processed_by uuid,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index payout_one_open on public.payout_requests (creative_id) where status = 'requested';

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id),
  opened_by uuid not null references public.profiles(id),
  reason text not null check (reason in ('no_show', 'late', 'not_as_agreed', 'not_delivered', 'other')),
  description text not null check (char_length(description) between 10 and 1000),
  creative_response text check (char_length(creative_response) <= 1000),
  previous_status text not null,
  status text not null default 'open' check (status in ('open', 'resolved')),
  client_refund_usd numeric(12,2),
  admin_note text,
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  sender_id uuid references public.profiles(id),
  kind text not null default 'text' check (kind in ('text', 'system', 'image')),
  body text not null default '' check (char_length(body) <= 2000),
  attachment_path text,
  system_key text,
  params jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.messages (booking_id, created_at);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id),
  client_id uuid not null references public.profiles(id),
  creative_id uuid not null references public.creative_profiles(user_id),
  rating int not null check (rating between 1 and 5),
  tags text[] not null default '{}' check (array_length(tags, 1) is null or array_length(tags, 1) <= 3),
  body varchar(500) not null default '',
  creative_reply varchar(500),
  created_at timestamptz not null default now()
);
create index on public.reviews (creative_id, created_at desc);

-- ---------- RLS ----------

alter table public.quote_requests enable row level security;
alter table public.quotes enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_events enable row level security;
alter table public.payments enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.refunds enable row level security;
alter table public.payout_requests enable row level security;
alter table public.disputes enable row level security;
alter table public.messages enable row level security;
alter table public.reviews enable row level security;

create policy "parties read requests" on public.quote_requests for select
  using (auth.uid() in (client_id, creative_id) or public.is_admin());
create policy "parties read quotes" on public.quotes for select
  using (auth.uid() in (client_id, creative_id) or public.is_admin());
create policy "parties read bookings" on public.bookings for select
  using (auth.uid() in (client_id, creative_id) or public.is_admin());
create policy "parties read booking events" on public.booking_events for select
  using (public.is_admin() or exists (select 1 from public.bookings b where b.id = booking_id and auth.uid() in (b.client_id, b.creative_id)));
create policy "parties read payments" on public.payments for select
  using (public.is_admin() or exists (select 1 from public.bookings b where b.id = booking_id and auth.uid() = b.client_id));
create policy "ledger readable by admin or own account" on public.ledger_entries for select
  using (public.is_admin() or user_id = auth.uid());
create policy "refunds readable by client/admin" on public.refunds for select using (client_id = auth.uid() or public.is_admin());
create policy "payouts readable by creative/admin" on public.payout_requests for select using (creative_id = auth.uid() or public.is_admin());
create policy "parties read disputes" on public.disputes for select
  using (public.is_admin() or exists (select 1 from public.bookings b where b.id = booking_id and auth.uid() in (b.client_id, b.creative_id)));
create policy "reviews are public" on public.reviews for select using (true);

create policy "chat parties read messages" on public.messages for select
  using (public.is_admin() or public.is_chat_party(booking_id::text));
create policy "chat parties send messages" on public.messages for insert
  with check (sender_id = auth.uid() and kind in ('text', 'image') and system_key is null
    and public.is_chat_party(booking_id::text));

alter publication supabase_realtime add table public.messages, public.payments, public.notifications, public.bookings;
