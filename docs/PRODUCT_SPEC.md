# ClientTalentLink — Product Spec (v1)

This is the source of truth for **what** the app does. If code, a prompt, or a mockup disagrees with this file, this file wins. Numbers in the design mockups are illustrative; the rules here are exact.

---

## 1. One-line summary

A mobile app (iOS, Android) plus a web admin panel where clients in Lebanon find, book and pay creative professionals. **All payment happens inside the app**, the platform **holds the money in escrow** until the job is done, and the platform keeps a **commission**.

## 2. Market and locale

| Item | Value |
|---|---|
| Country | Lebanon only (v1) |
| Areas | 9 governorates and their main cities — `data/lebanon-locations.json` |
| Currency | USD only. Store money as `numeric(12,2)`. Display as `$1,200` (no decimals when whole), `$1,200.50` otherwise |
| Languages | English (default) and Arabic (full RTL). Every user-facing string goes through i18n from day one |
| Time zone | `Asia/Beirut` for every date rule (due dates, expiries, "today") |
| Payment provider | **Whish** only (collection). Payouts and refunds are sent by an admin from the Whish business account, then recorded in the app |

## 3. Roles

- **Client** — searches, requests quotes, pays, confirms the job, reviews.
- **Creative** — a professional (solo). Builds a profile and portfolio, answers requests with quotes, does the job, withdraws earnings. A person picks one role at sign-up; a creative can also book other creatives later (not in v1).
- **Admin** — the owner. Verifies creatives, handles disputes, sends payouts and refunds, edits platform rules, sees revenue. Admin is a flag on a profile (`is_admin`), not a separate app.

## 4. Categories and work modes

Eight categories (`data/catalog.json`): Photographers, Videographers, Editors, Designers, Filmmakers & directors, Drone operators, Content creators, Motion & animation. A creative can pick up to 3.

Each category has a **work mode** that decides the request form:

- **On-site** (photo, video, film, drone, content): event type, date, start time, hours of coverage, governorate + city.
- **Remote** (editing, design, motion): project type, deadline date, structured deliverables (quantity + a short pick-list of formats), no location.

The request form uses the work mode of the category the client is booking for (a creative with mixed categories: the client picks which service first).

## 5. The booking flow

### 5.1 Steps

1. **Discover** — client browses by category/area/date/price/rating; opens a creative profile (portfolio, packages, reviews, stats).
2. **Request** (client → creative) — **structured form only, no free text**: work details (see §4), optional package, budget band, and up to 5 **preset yes/no questions** from the category.
   - Request expires if the creative does not reply within **48 hours**.
   - A client can have at most **5 open requests** at a time (anti-spam).
3. **Quote** (creative → client) — price (USD), yes/no answers to the client's questions, included items (short lines), delivery time, optional **note ≤ 200 characters**, validity **24 / 48 / 72 h**. All text is contact-filtered (§8). Creative can also **decline** with a reason from a list.
4. **Accept & pay deposit** — client reviews the quote and pays the **30% deposit** through Whish. On successful payment:
   - booking becomes **Confirmed**,
   - the job date is blocked on the creative's calendar,
   - **contact unlocks**: both see each other's phone number, free chat opens.
5. **Pay balance** — the remaining **70%** is due **3 days before the job date** (on-site: event date; remote: deadline), paid in the app. Reminders at 7 days, 2 days, and on the due date (09:00 Beirut).
6. **Job happens**.
   - On-site: the job is "done" automatically when `event start + hours` has passed.
   - Remote: the creative taps **Mark as delivered** (delivery itself happens in chat — files or links).
7. **Confirm** — the client taps **Confirm job done**, or it **auto-confirms 72 hours** after step 6 if the client does nothing and has not opened a dispute.
8. **Release** — the creative's share moves to their **available balance**; the commission moves to platform revenue.
9. **Review** — the client can leave a 1–5 star review with optional tags and text (filtered). Only bookings completed in the app can be reviewed.

### 5.2 Booking statuses

`awaiting_deposit → confirmed → paid_in_full → awaiting_confirmation → completed`

Side exits: `disputed`, `cancelled_by_client`, `cancelled_by_creative`, `cancelled_unpaid_balance`, `expired_unpaid_deposit`, `resolved` (after a dispute).

- `awaiting_deposit` exists only while a deposit payment is in progress. If the payment does not succeed within **60 minutes**, the booking becomes `expired_unpaid_deposit` and the quote is usable again while still valid.
- A booking may only move along the arrows above; every transition happens in a database function (never from the app directly) and writes to `booking_events`.

### 5.3 Double-booking

On-site creatives have a setting **"One on-site job per day"** (default on). When a deposit succeeds for a date, other open requests/quotes of that creative for the same date are closed as `date_unavailable` and those clients are notified. Remote jobs never block dates.

## 6. Money rules

All values are admin-editable in **Platform rules** (`platform_settings`); these are the defaults.

| Rule | Default |
|---|---|
| Commission | **10%** of the booking price, paid by the creative (deducted) |
| Returning-client commission | **5%** when the same client has at least one earlier *completed* booking with the same creative |
| Deposit | **30%** of price, due at acceptance |
| Balance | **70%**, due **3 days** before the job date |
| Auto-confirm | **72 hours** after the job is done / delivered |
| Free-cancellation window | until **14 days** before the job date, with a **5% fee** |
| Minimum payout | **$20** |
| Client fees | **None** — the client pays exactly the quoted price |

Rounding: `deposit = round(price × 0.30, 2)`, `balance = price − deposit`, `commission = round(price × rate, 2)`, `creative_share = price − commission`. Commission rate is **snapshotted on the quote** when it is sent.

**Worked example** — price $1,200, first booking:
deposit $360, balance $840, commission $120, creative receives **$1,080**, platform keeps **$120**.

Money is only ever moved by database functions that write balanced **ledger entries** (see `docs/PAYMENTS.md`). No table the app can write to holds a balance.

## 7. Cancellations, no-shows, disputes

| Situation | Client gets back | Creative gets | Platform keeps |
|---|---|---|---|
| Client cancels **≥ 14 days** before | everything paid − 5% of amount paid | 0 | the 5% fee |
| Client cancels **< 14 days** before | everything paid − deposit | deposit − commission on deposit | commission on deposit |
| Balance not paid by due date (auto, end of due date) | same as "client cancels < 14 days" | same | same |
| Creative cancels (any time) | **100%** | 0 + **1 strike** | 0 |
| Dispute resolved by admin | any split the admin sets (full refund, full release, or custom split) | the rest, minus commission on the creative's part | commission on the creative's part |

- **Disputes**: the client can open one from the job date until auto-confirm (reasons: no-show, late, not as agreed, not delivered, other + description). Opening a dispute **freezes** auto-confirm. Creative can add their side. Admin resolves with a split and a note. Both parties are notified.
- **Creative no-show**: client opens a dispute "Creative didn't show"; admin normally refunds 100% and adds a strike.
- Refunds are **sent by the admin via Whish** and recorded (`refunds` table, status `pending → sent`, with Whish reference).

## 8. Contact protection (the core anti-bypass rule)

**Before the deposit is paid, the client and creative cannot exchange contact details.**

1. **No free chat before payment.** Requests and quotes use structured fields. The only free text before payment is written by the creative (bio, headline, package text, quote note, included items, portfolio captions) and is filtered.
2. **Contact filter** — every free-text field is checked **in the database** (cannot be bypassed) and mirrored in the app for instant feedback before saving. It blocks:
   - phone numbers: Arabic-Indic digits (`٠-٩`, `۰-۹`) are converted first; dates (`14/11/2026`, `2026-11-14`) and year ranges (`2024-2026`) are ignored; then spaces, dots, dashes and brackets between digits are removed and any run of **7+ digits** is blocked (covers `71 234 567`, `+961 3 123456`, `00961…`),
   - numbers written as words in English, Arabizi (e.g. `sab3a`, `wa7ad`, `tleti`), or Arabic (`سبعة`) — 5+ digit-words in a row, mixed with digits allowed,
   - emails (incl. "name at gmail dot com"), URLs and domains (`http`, `www.`, `.com`, `.lb`, `.me`, `wa.me`, `t.me`, `bit.ly`, `linktr.ee`),
   - social handles and apps (whole words only): `@handle`, instagram/insta/ig, whatsapp/wtsp/watsap, telegram, snapchat, tiktok, facebook/fb, messenger, viber and Arabic equivalents (واتساب، انستغرام، انستا، تلغرام، فيسبوك),
   - phrases such as "call me", "text me", "dm me", "my number", "رقمي", "اتصل".
3. **When blocked**: the app catches it before saving and shows a friendly message ("Contact details can't be shared before booking. They unlock automatically after the deposit."). If someone bypasses the app, the database **does not store the text** (new text → empty, edited text → previous value kept) and still records the attempt. A `moderation_flags` row is written either way.
   - 1st flag → warning only. Each further flag within 90 days → **1 strike**.
   - **3 strikes → automatic suspension** (hidden from search, cannot send quotes or requests) until an admin reviews. Admin can remove strikes.
4. **Profile media**: portfolio images are reviewed during verification; clients can **Report** a profile ("contact info in photos"). Video links are not allowed in v1 (uploads of images only).
5. **After the deposit** chat is free text (no filter); phone numbers are shown on the booking screen. Chat exists only for bookings with unlocked contact.
6. The creative's and client's phone numbers live in a separate private table readable only by the owner, admins, and the other party of an **unlocked** booking.

## 9. Trust and verification

- A creative is **not visible in search** until an admin approves them.
- Verification requires: ID front + back, a selfie, at least **6 portfolio images**, at least **1 package**, base city and service areas, and a Whish phone number for payouts.
- Admin approves or rejects with a reason; the creative can resubmit.
- Badges: **Verified** (approved), **Fast reply** (median first reply < 3 h over the last 20 requests), **Top rated** (≥ 4.8 with ≥ 10 reviews).
- Rating shown = simple average, with count. Search ranking "Top rated" uses a Bayesian average (prior 4.5, weight 5).

## 10. Reviews

- One review per completed booking, by the client, within 30 days of completion.
- 1–5 stars, up to 3 tags (Punctual, Creative, Professional, Great value, Fast delivery, Friendly), optional text ≤ 500 chars (filtered).
- Creative can post one public reply (filtered).
- Label on each review: "Booked on ClientTalentLink".

## 11. Notifications (push + in-app list)

Client: quote received, quote expiring (6 h left), deposit confirmed / failed, balance reminders, balance paid, job tomorrow, remote job delivered, please confirm (24 h before auto-confirm), booking completed, refund sent, dispute updates, new chat message.
Creative: new request, request expiring (6 h left), quote accepted (deposit paid), balance paid, job tomorrow, payment released, payout sent, verification result, strike added, dispute opened/resolved, new chat message.
Admin (in admin panel only): new verification, new dispute, new payout request.

## 12. Admin panel (web)

Overview KPIs (booked value, platform revenue, held in escrow, active bookings) · Bookings (search, detail with timeline + ledger, admin cancel with split, force complete) · Disputes (resolve with split) · Verification queue (view private docs via signed URLs, approve/reject with reason) · Payout requests (mark as sent with Whish reference, or reject) · Refunds to send (mark as sent) · Users (search, strikes, suspend/ban, remove strike) · Moderation flags · Platform rules (edit settings) · Revenue (by month, CSV export). Every admin action is written to `audit_log`.

## 13. Out of scope for v1 (keep the code open for them)

Equipment marketplace · studios/teams with several members · loyalty points · creative subscription plan · dark mode · video uploads in portfolio · card payments · clients outside Lebanon · phone-OTP sign-in · in-app file delivery storage (use chat links/files).

## 14. Glossary

- **Held / escrow** — money paid by a client that is not yet released.
- **Available** — money released to a creative that they can withdraw.
- **Unlock** — the moment the deposit succeeds; contact details and chat become available.
- **Job date** — event date (on-site) or deadline (remote).
