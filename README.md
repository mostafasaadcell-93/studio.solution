# ClientTalentLink

A Lebanon marketplace where clients book creatives (photographers, videographers, editors, designers…)
and **pay only inside the app**: 30% deposit, 70% balance, money held in escrow, released after the job,
10% commission (5% for returning clients). English + Arabic (RTL). Expo (iOS/Android/web) + Supabase.

**→ Start with [SETUP.md](SETUP.md)** (step-by-step, Windows).

## What's built

| Area | Status |
|---|---|
| Client app: sign-up, area picker, Home, Explore + filters, creative profiles, request a quote (on-site & remote), quote review, deposit & balance payment, booking tracker, cancel (shows exact refund first), disputes, reviews, chat, notifications, saved creatives | ✅ |
| Categories: 14 categories, each with specialties (≈230, EN/AR). Creatives pick up to 10; clients filter by them in Explore; shown on profiles and cards | ✅ |
| Creative app: 7-step onboarding with verification, Today dashboard, Requests, send quote (live fee breakdown), calendar with day blocking, inbox, wallet & withdraw, edit profile | ✅ |
| Admin panel (web, `/admin`): overview KPIs, bookings with ledger, disputes with split, verification queue, payouts, refunds, users & strikes, moderation, revenue CSV, platform settings | ✅ |
| Database: all tables + row-level security, double-entry ledger, every money rule as server functions, contact-sharing filter, scheduled jobs | ✅ tested (`supabase/tests`) |
| Payments | ✅ test payments (mock). ✅ Whish code written + tested against a fake Whish server; needs your merchant credentials (SETUP.md §6) |
| Push notifications | ✅ code ready; needs an EAS build + one Supabase webhook (SETUP.md) |
| Security | ✅ `npm run check:security`: ~100 attacks through the public API (other users' data, self-promotion, fake payments, admin functions, contact-filter bypass), all refused |
| Auth emails | ✅ password reset + email confirmation open the app; branded English/Arabic templates in `supabase/templates/` |
| Tests | ✅ `npm test` (logic), `npm run test:db` (money rules), `npm run e2e` (full booking in a browser), `npm run check:security` |
| Admin | ✅ guide for daily work, verification, disputes, payouts: `docs/ADMIN_GUIDE.md` |
| Store | ✅ listing texts EN/AR, privacy answers, reviewer notes: `docs/STORE_LISTING.md` (screenshots in the store kit zip) |
| Legal texts | ⚠️ drafts in `src/features/legal/content.ts`, need a lawyer |

## Project map

| Path | What |
|---|---|
| `src/app/` | Screens (Expo Router). `(client)` and `(creative)` tabs, `admin/` web panel, `onboarding/` |
| `src/features/` | Data hooks and feature components (auth, market, wallet, admin, push…) |
| `src/components/ui/` | Design-system components (match `design/screens/`) |
| `src/i18n/en.json`, `ar.json` | Every user-facing string (≈700 keys) |
| `supabase/migrations/` | Database: tables, security, money functions, jobs |
| `supabase/functions/` | Edge functions: Whish payments + push |
| `supabase/tests/` | SQL tests: money flows (~90 checks) and contact filter |
| `scripts/` | Demo data seed, reference-data and push-string generators |
| `docs/` | Product spec, payments, database, design system (sources of truth) |
| `PROMPTS.md` | Original step-by-step Cursor prompts (Fix-it and Review prompts still useful) |

## Main rules (short)

- Clients pay **30% deposit** in the app to confirm and the **70% balance** 3 days before the job. Never cash.
- Money is **held** and released to the creative **72 hours after the job** unless there's a dispute.
- **No contact details before the deposit.** Text is filtered in the app and in the database; 3 strikes suspend.
- Lebanon only, all 9 governorates, English and Arabic, USD, Whish only.
