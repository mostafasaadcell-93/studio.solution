# Database (Supabase / Postgres)

Rules for every migration:
- One migration file per step in `supabase/migrations/` via `supabase migration new <name>`. Never edit a migration that has already been applied; add a new one.
- **RLS enabled on every table**, with explicit policies. Default deny.
- Money, booking status and moderation changes only through `SECURITY DEFINER` functions with `set search_path = public`, that check `auth.uid()` and roles themselves. `revoke all on function … from public, anon;` then `grant execute … to authenticated` only where needed.
- Timestamps `timestamptz default now()`. Dates for jobs are `date` + `time` interpreted in `Asia/Beirut`.
- After schema changes run `supabase gen types typescript --linked > src/lib/database.types.ts`.

## Reference data (seeded from `data/*.json`, read-only to users)

- `governorates(id text pk, name_en, name_ar, sort)`
- `cities(id text pk, governorate_id fk, name_en, name_ar, sort)`
- `categories(id text pk, name_en, short_en, name_ar, short_ar, icon, work_mode 'on_site'|'remote', sort)`
- `preset_questions(id text pk, category_id fk, text_en, text_ar, sort)`
- `event_types(id text pk, name_en, name_ar, sort)`, `project_types(id text pk, name_en, name_ar, sort)`
- `platform_settings(key text pk, value jsonb, updated_at, updated_by)` — keys: `commission_rate` 0.10, `repeat_commission_rate` 0.05, `deposit_rate` 0.30, `balance_due_days_before` 3, `auto_confirm_hours` 72, `free_cancel_days_before` 14, `cancel_fee_rate` 0.05, `request_expiry_hours` 48, `max_open_requests` 5, `deposit_payment_window_minutes` 60, `min_payout_usd` 20, `strikes_to_suspend` 3. Readable by everyone authenticated, writable by admins only.

## Users

- `profiles(id uuid pk = auth.users.id, role 'client'|'creative', full_name, avatar_path, governorate_id, city_id, locale 'en'|'ar', is_admin bool default false, status 'active'|'suspended'|'banned', strikes int default 0, created_at)`
  - Public read of: id, role, full_name (first name + last initial for clients: expose via view `public_profiles`), avatar_path.
  - Owner can update own row **except** `role` (after onboarding), `is_admin`, `status`, `strikes` (use a trigger to reject changes to protected columns unless admin).
- `private_contacts(user_id pk, phone_e164, whish_phone_e164)` — read: owner, admin, or the other party of a booking with `contact_unlocked_at is not null` (function `can_view_contact(target uuid)`). Write: owner.
- `push_tokens(user_id, token, platform, updated_at)` — owner only.

## Creatives

- `creative_profiles(user_id pk fk profiles, headline, bio, base_city_id, service_governorate_ids text[], travels bool, years_experience int, languages text[], starting_price_usd numeric(12,2), one_job_per_day bool default true, accepting_requests bool default true, verification_status 'draft'|'pending'|'approved'|'rejected', rejection_reason, verified_at, rating_avg numeric(3,2), rating_count int, jobs_done int, median_reply_minutes int, created_at, updated_at)`
- `creative_categories(creative_id, category_id, pk(creative_id, category_id))` — max 3 (trigger).
- `portfolio_items(id, creative_id, storage_path, caption, width, height, sort, created_at)`
- `packages(id, creative_id, category_id, title, description, price_usd, hours int null, deliverables text[], is_active, sort)`
- `verification_documents(id, creative_id, kind 'id_front'|'id_back'|'selfie', storage_path, created_at)` — owner insert, admin read. Never public.
- `availability_blocks(id, creative_id, date, source 'manual'|'booking', booking_id null, unique(creative_id, date, source, booking_id))`
- `favorites(client_id, creative_id, created_at, pk(client_id, creative_id))`
- Public view `v_creative_cards` (approved + active + not suspended) used by search.

## Requests, quotes, bookings

- `quote_requests(id, client_id, creative_id, category_id, work_mode, event_type_id null, project_type_id null, job_date date, start_time time null, hours int null, governorate_id null, city_id null, deliverables jsonb null, package_id null, budget_min_usd null, budget_max_usd null, question_ids text[], status 'pending'|'quoted'|'declined'|'expired'|'cancelled'|'date_unavailable', decline_reason null, expires_at, created_at)`
- `quotes(id, request_id fk unique, creative_id, client_id, price_usd, commission_rate, question_answers jsonb, included_items text[], delivery_days int, note varchar(200), valid_until, status 'sent'|'accepted'|'declined'|'expired'|'withdrawn', created_at)`
- `bookings(id, code text unique 'CH-' + 4–6 digits, quote_id, request_id, client_id, creative_id, category_id, work_mode, job_date, start_time, hours, city_id, price_usd, deposit_usd, balance_usd, commission_rate, commission_usd, creative_share_usd, balance_due_date date, status (see PRODUCT_SPEC §5.2), contact_unlocked_at, delivered_at, done_at, auto_confirm_at, completed_at, completed_by 'client'|'auto'|'admin', cancelled_at, cancelled_by, cancel_reason, created_at)`
- `booking_events(id, booking_id, type, actor_id null, data jsonb, created_at)` — timeline shown in the app.
- `payments(id, booking_id, kind 'deposit'|'balance', amount_usd, provider 'mock'|'whish', provider_ref unique null, status 'pending'|'succeeded'|'failed'|'expired', raw jsonb, created_at, settled_at)`
- `ledger_entries` — see `docs/PAYMENTS.md` §4.
- `refunds(id, booking_id, client_id, amount_usd, reason, status 'pending'|'sent', whish_reference, processed_by, processed_at, created_at)`
- `payout_requests(id, creative_id, amount_usd, whish_phone_e164, status 'requested'|'sent'|'rejected', whish_reference, reject_reason, processed_by, processed_at, created_at)`
- `disputes(id, booking_id unique, opened_by, reason 'no_show'|'late'|'not_as_agreed'|'not_delivered'|'other', description, creative_response, status 'open'|'resolved', client_refund_usd null, admin_note, resolved_by, resolved_at, created_at)`
- `messages(id, booking_id, sender_id null (null = system), body, attachment_path null, kind 'text'|'system'|'image', created_at, read_at)` — only when the booking has `contact_unlocked_at`. Realtime enabled.
- `reviews(id, booking_id unique, client_id, creative_id, rating 1–5, tags text[], body varchar(500), creative_reply varchar(500), created_at)`
- `notifications(id, user_id, type, title_key, body_key, params jsonb, data jsonb, read_at, created_at)` — store i18n keys + params so text shows in the reader's language.
- `moderation_flags(id, user_id, source, excerpt, rule, action 'warned'|'strike', created_at, reviewed_by, reviewed_at)`
- `reports(id, reporter_id, target_user_id, reason, details, status 'open'|'closed', created_at)`
- `audit_log(id, actor_id, action, entity, entity_id, data jsonb, created_at)`

## Key functions (RPC) — all `SECURITY DEFINER`, all check the caller

| Function | Who | Does |
|---|---|---|
| `contains_contact_info(text) returns text` | internal | returns the matched rule name or null (normalises digits, words, spacing) |
| `check_contact_info(text) returns text` | signed in | app pre-check before saving (same logic, no side effects) |
| `enforce_contact_filter()` trigger | internal | BEFORE insert/update of filtered text columns (column list passed as trigger args). On a match it does **not** raise (that would roll back the flag): it blanks the new value on insert / restores `OLD` on update, removes offending items from text arrays, and calls `record_contact_violation()` |
| `record_contact_violation(user, source, excerpt, rule)` | internal | writes `moderation_flags`; 1st in 90 days = warning, then +1 strike each; at `strikes_to_suspend` sets `profiles.status = 'suspended'` and notifies admins. RPCs that write free text (e.g. `send_quote`) check first and **return** `{ok:false, error:'CONTACT_INFO_BLOCKED'}` after recording, instead of raising |
| `search_creatives(p_category, p_governorate, p_city, p_date, p_min_price, p_max_price, p_min_rating, p_include_travel, p_sort, p_limit, p_offset)` | anyone signed in | approved + accepting + not suspended + free on date |
| `create_quote_request(...)` | client | validates limits, sets `expires_at` |
| `send_quote(request_id, ...)` | creative | validates, snapshots commission rate (repeat-client check) |
| `decline_request(request_id, reason)` | creative | |
| `decline_quote(quote_id)` | client | |
| `settle_payment(payment_id, provider_ref)` | service role only | see PAYMENTS §3.1 |
| `mark_delivered(booking_id)` | creative (remote) | sets `delivered_at`, `auto_confirm_at` |
| `confirm_booking(booking_id)` | client | → `complete_booking` |
| `complete_booking(booking_id, by)` | internal/admin | release txn |
| `cancel_booking(booking_id, reason)` | client or creative | policy math |
| `open_dispute(booking_id, reason, description)` / `respond_dispute(...)` | client / creative | freezes auto-confirm |
| `resolve_dispute(dispute_id, client_refund_usd, note)` | admin | |
| `request_payout(amount)` / `mark_payout_sent(id, ref)` / `reject_payout(id, reason)` | creative / admin / admin | |
| `mark_refund_sent(id, ref)` | admin | |
| `review_creative(creative_id, approve bool, reason)` | admin | |
| `set_user_status(user_id, status)` / `remove_strike(user_id, flag_id)` | admin | |
| `update_setting(key, value)` | admin | audit logged |

## Scheduled jobs (`pg_cron`, every 5–10 minutes unless noted)

`expire_requests` · `expire_quotes` · `expire_unpaid_deposits` · `reconcile_pending_payments` (calls Edge Function via `pg_net`) · `send_balance_reminders` (hourly; 7 d, 2 d, due day 09:00 Beirut) · `cancel_unpaid_balances` (00:05 Beirut, for due dates that ended) · `mark_onsite_done` (sets `done_at` and `auto_confirm_at` after event end) · `auto_confirm_bookings` · `recompute_creative_stats` (nightly) · `notify_expiring` (requests/quotes with 6 h left).

## Storage buckets

- `avatars` — public read, owner write (`avatars/{user_id}/…`).
- `portfolio` — public read, owner write (`portfolio/{creative_id}/…`), images only, max 8 MB, resize on client to 2048 px long edge before upload.
- `verification` — **private**; owner insert; admin read via signed URL (60 s).
- `chat` — private; read/write by the two parties of an unlocked booking (`chat/{booking_id}/…`).
