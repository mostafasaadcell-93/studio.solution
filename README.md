# Creative Hub — build kit for Cursor

Everything Cursor needs to build the app the right way: the rules, the money logic, the database plan, the design, and the prompts to paste one by one.

## What's inside

| Path | What it is |
|---|---|
| `PROMPTS.md` | **Start here.** 15 prompts to paste into Cursor in order, each with a "Check" list |
| `.cursor/rules/` | Rules Cursor follows automatically on every request (stack, security, design) |
| `docs/PRODUCT_SPEC.md` | Every business rule: booking flow, 30% deposit, 10% commission, cancellations, contact blocking |
| `docs/PAYMENTS.md` | How money moves: Whish, escrow, ledger, payouts, refunds |
| `docs/DATABASE.md` | Tables, security rules, server functions, scheduled jobs |
| `docs/DESIGN_SYSTEM.md` | Exact colors, fonts, components |
| `docs/SCREENS.md` | Every screen and route |
| `design/screens/` | 14 mockups — open them in your browser |
| `data/` | Lebanon's 9 governorates + 79 cities (English/Arabic), categories and preset questions |

## Why a fresh project instead of the old Bolt code

The old project had fake payments (money added from nothing), no escrow, no request/quote flow, no contact protection, and crypto payouts. Fixing it would take longer than building clean with these rules. Nothing from it is reused.

**Important:** the old project's `.env` file contained filled-in keys (Supabase, Whish, Bybit, PayPal). If any of them were real, rotate them now, especially Bybit.

## How to use it

1. Install **Cursor**, **Node.js (LTS)**, **Git**, and **Expo Go** on your phone.
2. Make an empty folder `creative-hub`, copy everything from this kit into it, and open the folder in Cursor.
3. Open `PROMPTS.md`. For each step: open a **new Agent chat**, paste the prompt, let it work, then do the Check list.
4. When a step works, save a checkpoint: `git add -A && git commit -m "Step N"`.
5. If something breaks, use the **Fix-it prompt** at the bottom of `PROMPTS.md`. Never skip a broken step.
6. After steps 8, 9 and 12, run the **Review prompt**. Those steps handle money.

Until you have Whish credentials, the app uses a **mock payment page** so you can build and test everything. Step 13 switches to real Whish.

## Accounts you'll need

- **Supabase** (database and server). The free plan is enough to build; upgrade before launch for daily backups.
- **Whish business/merchant account** with API access. Start this early, since approval can take time. Ask them the questions in `docs/PAYMENTS.md` §2.
- **Expo** account (free), for building the app files.
- **Apple Developer** (yearly fee) and **Google Play Console** (one-time fee) to publish.

## Do these in parallel with the build (not code)

- **Legal:** the platform holds clients' money before paying creatives. Ask a Lebanese lawyer/accountant and Whish what's required for that, and have the Terms of Service and Privacy Policy reviewed.
- **Supply first:** sign up your first 30–50 good creatives (weddings and events are the strongest start) before marketing to clients. Their real portfolio photos replace the placeholders.
- **Name and logo:** "Creative Hub" is a working name. Check it's free in Lebanon and on the app stores before you print anything.

## Main rules (short version)

- Clients pay **30% deposit** in the app to confirm and the **70% balance** 3 days before the job. The client never pays in cash.
- The app **holds** the money and releases it to the creative **72 hours after the job** unless there's a dispute.
- Platform commission: **10%** (5% for returning clients), taken from the creative's share.
- **No contact details before the deposit.** Requests and quotes are forms, text is filtered, and phone and chat unlock after payment.
- Lebanon only, all 9 governorates, English and Arabic, USD, Whish only.
