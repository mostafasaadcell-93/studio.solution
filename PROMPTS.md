# Cursor prompts — build Creative Hub step by step

**How to use this file**
- Use Cursor's **Agent** mode with the strongest model available.
- Do **one prompt per new chat** (click "New chat" each time), in order. Each prompt tells Cursor which docs to read, so it doesn't need the old chat.
- Copy the whole block inside the grey box. Where it says `[ ]`, fill in your value.
- After each step: do the **Check** list yourself. If something fails, use the **Fix-it prompt** at the bottom. Don't move on with a broken step.
- After each working step, save a checkpoint: in Cursor's terminal run `git add -A && git commit -m "Step N done"`.
- Mockup images: if a step builds a screen, open the matching file from `design/screens/` in your browser, take a screenshot, and drag it into the Cursor chat together with the prompt. Cursor matches a picture much better than words.

---

## Step 1 — Project setup and design components

**Before you start:** install [Node.js LTS](https://nodejs.org), [Git](https://git-scm.com), and the **Expo Go** app on your phone. Put this kit's files in an empty folder called `creative-hub` and open that folder in Cursor.

```
Read .cursor/rules/project.mdc, @docs/DESIGN_SYSTEM.md and @docs/SCREENS.md.

Set up the app:
1. Create a new Expo app (latest stable SDK, TypeScript, Expo Router) with `npx create-expo-app@latest tmp-app`. Move everything from tmp-app into the project root WITHOUT touching the existing docs/, data/, design/, .cursor/, README.md and PROMPTS.md, then delete tmp-app. Use `src/app` as the routes folder and remove the template's example screens and components.
2. Install with `npx expo install` where possible: @supabase/supabase-js, @react-native-async-storage/async-storage, expo-secure-store, expo-crypto, react-native-url-polyfill, @tanstack/react-query, zustand, react-hook-form, zod, @hookform/resolvers, i18next, react-i18next, expo-localization, expo-image, lucide-react-native, react-native-svg, react-native-reanimated, react-native-gesture-handler, @gorhom/bottom-sheet, expo-web-browser, expo-linking, expo-notifications, expo-image-picker, expo-image-manipulator, expo-location, expo-haptics, expo-updates, date-fns, date-fns-tz, @shopify/flash-list, @expo-google-fonts/fraunces, @expo-google-fonts/plus-jakarta-sans, @expo-google-fonts/ibm-plex-sans-arabic.
3. app.json: name "Creative Hub", slug "creative-hub", scheme "creativehub", ios.bundleIdentifier and android.package "com.creativehub.app", orientation portrait, userInterfaceStyle "light", splash and adaptive icon background #F7F3EC.
4. Create src/theme/tokens.ts EXACTLY as in DESIGN_SYSTEM §1 and src/theme/typography.ts from §2 (text style presets + a helper that swaps to IBM Plex Sans Arabic when the language is Arabic). Load all fonts in src/app/_layout.tsx and keep the splash screen until they are loaded.
5. i18n: src/i18n/index.ts with i18next, en.json and ar.json, device-language detection (default English), and a useLanguage() hook that changes language, calls I18nManager.forceRTL for Arabic, and reloads the app (expo-updates reloadAsync; DevSettings.reload in development).
6. Build every UI primitive listed in DESIGN_SYSTEM §3 in src/components/ui/ (typed props, variants, pressed states, haptics on primary buttons, accessibility labels) plus an index.ts that exports them. Build the custom Drone icon as an SVG component (copy the path from design/screens/02-home.html).
7. Create a developer gallery screen at src/app/(dev)/ui.tsx that shows every component in every variant, on the paper background, and make src/app/index.tsx redirect to it for now.
8. Add package.json scripts "typecheck": "tsc --noEmit" and "lint": "expo lint". Make sure .gitignore ignores .env, .env.*, except .env.example. Run `git init` if the folder is not a repository yet.

When done, run typecheck and lint, fix all errors, and tell me exactly how to open the gallery on my phone with Expo Go and in a web browser.
```

**Check:** run `npx expo start`, scan the QR code with Expo Go. The gallery should look like `design/screens/14-design-system.html` (open it in your browser): warm off-white background, black buttons, amber accent, serif headings. Press `w` in the terminal to see it in the browser too.

---

## Step 2 — Database foundation (Supabase)

**Before you start:** create a free project at [supabase.com](https://supabase.com) (region closest to Lebanon, e.g. Frankfurt). Save the database password. From *Project Settings → API* copy the **Project URL** and the **anon public key**. Install the Supabase CLI (`npm i -g supabase` or see supabase.com/docs/guides/cli) and run `supabase login`.

```
Read .cursor/rules/project.mdc, .cursor/rules/backend.mdc, @docs/DATABASE.md and @docs/PRODUCT_SPEC.md.

1. Run `supabase init` in the project root and link it to my project with `supabase link --project-ref [YOUR PROJECT REF]`.
2. Create .env.example and .env (gitignored) with EXPO_PUBLIC_SUPABASE_URL=[YOUR URL] and EXPO_PUBLIC_SUPABASE_ANON_KEY=[YOUR ANON KEY]. Create src/lib/supabase.ts: on native store the session with the "LargeSecureStore" pattern from the Supabase Expo docs (AES key in expo-secure-store, encrypted session in AsyncStorage); on web use localStorage. autoRefreshToken on, detectSessionInUrl off on native. Handle AppState to start/stop auto refresh.
3. Write scripts/build-reference-migration.ts that reads data/lebanon-locations.json and data/catalog.json and writes a SQL migration inserting governorates, cities, categories, preset_questions, event_types and project_types (upsert on id). Create the reference tables in a migration BEFORE it, then generate and add the insert migration. Also insert the platform_settings defaults listed in DATABASE.md.
4. Migration: profiles, private_contacts, push_tokens, creative_profiles, creative_categories, portfolio_items, packages, verification_documents, availability_blocks, favorites — with RLS policies exactly as described in DATABASE.md, the public_profiles and v_creative_cards views, a trigger that blocks non-admins from changing protected columns (role after onboarding, is_admin, status, strikes), and a trigger on auth.users that creates the profiles row from sign-up metadata (role, full_name, locale).
5. Migration: storage buckets avatars, portfolio, verification, chat with the policies from DATABASE.md.
6. Push with `supabase db push`, then generate types into src/lib/database.types.ts and add an npm script "db:types" for it.
7. In the dev gallery, add a small "Database check" card that loads the number of governorates and cities from Supabase and shows "9 governorates · 79 cities".

Typecheck, lint, and tell me how to verify the tables in the Supabase dashboard.
```

**Check:** the gallery shows "9 governorates · 79 cities". In the Supabase dashboard → Table Editor you see the tables, and each has "RLS enabled".

---

## Step 3 — Contact-protection filter

```
Read @docs/PRODUCT_SPEC.md section 8, @docs/DATABASE.md (contact filter rows) and .cursor/rules/backend.mdc.

Build the contact-protection system:
1. SQL function contains_contact_info(text) returns the matched rule name or null. Normalise first: Arabic-Indic digits to 0-9, lowercase, strip diacritics/tatweel, map number words to digits (English: zero/oh, one…nine; Arabizi: sifr, wa7ad/wahad, tnen/itnen, tleti/tlete/tlate, arb3a/arba3a, khamse/5amse, sitte, sab3a, tmene/tamene, tis3a; Arabic: صفر واحد اثنين/اتنين ثلاثة/تلاتة أربعة خمسة ستة سبعة ثمانية/تمانية تسعة). Ignore dates (dd/mm/yyyy, yyyy-mm-dd) and year ranges (2024-2026). Rules: phone (7+ digits after removing spaces, dots, dashes, brackets between digits), number_words (5+ number words in a row, digits allowed in between), email (incl. "at … dot com"), url/domain (http, www., .com, .net, .lb, .me, wa.me, t.me, bit.ly, linktr.ee), handle (@ followed by 3+ letters/digits/dots/underscores), social_app — whole words only, so "big" or "snapshot" never match (instagram, insta, ig, whatsapp, whats app, wtsp, wts, watsap, telegram, snap, snapchat, tiktok, facebook, fb, messenger, viber, واتساب, انستغرام, انستا, تلغرام, فيسبوك, سناب), contact_phrase (call me, text me, dm me, message me on, my number, reach me, رقمي, اتصل بي, كلمني).
2. check_contact_info(text) RPC for the app (no side effects), and src/lib/contactFilter.ts implementing the SAME logic in TypeScript for instant feedback, with a React hook useContactFilter(value) returning {blocked, rule, message}.
3. Tables moderation_flags and reports (see DATABASE.md) with RLS (admins read all; users read their own flags).
4. record_contact_violation(user_id, source, excerpt, rule): 1st flag in 90 days = 'warned', each later one = 'strike' (+1 profiles.strikes); when strikes reach platform_settings.strikes_to_suspend set status 'suspended'. Insert a notification for the user.
5. Generic BEFORE INSERT/UPDATE trigger function enforce_contact_filter() that takes the column names as trigger arguments. On a match it must NOT raise (that would roll back the flag): on insert set the text column to '' (or remove offending items from text[] columns); on update keep the OLD value; then call record_contact_violation. Attach it now to creative_profiles(headline, bio), packages(title, description, deliverables), portfolio_items(caption), profiles(full_name).
6. Tests with the SAME cases in SQL (supabase/tests/contact_filter.test.sql with pgTAP) and TypeScript (vitest, src/lib/contactFilter.test.ts). At least these:
   MUST BLOCK: "call me 71 234 567", "70-123-456", "+961 3 123456", "00961 71 123 456", "٧١٢٣٤٥٦٧", "seven one two three four five six", "sab3a wa7ad tnen tleti arb3a", "7 one 2 three 4 five 6", "my insta is @studio.karim", "find me on instagram", "whatsapp me", "wtsp", "karim at gmail dot com", "karim@gmail.com", "www.karimphoto.com", "wa.me/96171234567", "رقمي ٧١٢٣٤٥٦٧", "راسلني على واتساب".
   MUST ALLOW: "8 hours of coverage", "600+ edited photos", "Delivery in 3 weeks", "2 photographers and a drone", "Full day package $1,500", "Wedding on 14/11/2026", "Available 2024-2026 season", "4K drone footage", "10 years of experience", "Album of 30 pages", "Golden-hour session at the old port".
7. A reusable <ContactSafeTextField> component that shows the friendly warning under the field as the user types and disables Save while blocked.

Push migrations, run all tests, typecheck and lint. Show me the test results.
```

**Check:** Cursor shows all tests passing. In the gallery, type "call me 71234567" into the ContactSafeTextField demo and the warning appears.

---

## Step 4 — Sign up, sign in, welcome and area picker

```
Read .cursor/rules/project.mdc, .cursor/rules/ui.mdc, @docs/SCREENS.md, @docs/DESIGN_SYSTEM.md and open design/screens/01-welcome.html and design/screens/04-location.html.

Build:
1. Auth context/provider (session, profile, role, loading) with react-query, and the root redirect in src/app/index.tsx: no session → (auth)/welcome; client without area → (onboarding)/client; creative without submitted profile → (onboarding)/creative/basics; creative pending review → submitted; otherwise the right tab group. Keep the (dev) gallery reachable in development.
2. (auth)/welcome exactly like the mockup (dark screen, 3 photo collage using local placeholder images from design/placeholders/, role cards, Get started, Log in link, العربية toggle using useLanguage()).
3. (auth)/sign-up (full name, email, password, phone with +961 prefix and Lebanese format validation, terms checkbox; role comes from the welcome choice), sign-in, forgot-password. Save the phone into private_contacts after sign-up. Friendly translated errors.
4. src/app/location-picker.tsx as a modal exactly like the mockup: search, "Use my current location" (expo-location → nearest city by a small lat/lng table you add to data for each governorate capital; if denied, just hide the button), governorate accordion with city chips from the database, "Include creatives who travel to you" switch, bottom button. It returns the choice to the caller (use a small zustand store or router params).
5. (onboarding)/client: pick area with the picker → save to profile → go to client tabs.
6. Tab layouts for (client) and (creative) with the tab bars from the mockups (icons, labels, badges placeholder), each tab a simple placeholder screen for now.
7. Profile tab (client) basic: name, area, language switch, sign out.
All strings in en.json and ar.json.

Typecheck, lint, and give me a test script: which accounts to create and what I should see.
```

**Check:** create a client account → pick an area → you land on the Home tab. Switch to Arabic in Profile → the app restarts right-to-left. Compare the welcome and area picker with `design/screens/01-welcome.html` and `04-location.html`.

---

## Step 5 — Creative onboarding and verification

```
Read @docs/PRODUCT_SPEC.md sections 4 and 9, @docs/DATABASE.md (creatives), @docs/SCREENS.md (onboarding/creative) and .cursor/rules/ui.mdc.

Build the creative onboarding wizard in src/app/(onboarding)/creative/ with a progress bar and the ability to leave and resume (save each step to the database as it's completed):
basics (headline, bio via ContactSafeTextField, years, languages) → categories (max 3, from DB) → areas (base city via location-picker, governorates served multi-select, travels switch, one-job-per-day switch shown only for on-site categories) → portfolio (pick ≥ 6 images, resize to max 2048 px with expo-image-manipulator, upload to storage 'portfolio/{uid}/…', reorder by drag or up/down, caption) → packages (at least 1 per chosen category: title, description, price, hours for on-site, deliverables list; all ContactSafe) → payout (Whish phone, +961) → verify (ID front, ID back, selfie; camera or library; upload to private 'verification' bucket) → submitted screen ("We're reviewing your profile, usually within 24 hours").
Submitting sets verification_status = 'pending' via an RPC submit_for_review() that checks all requirements server-side and returns which ones are missing.

Also build src/app/(creative)/profile/edit.tsx reusing the same step components as sections, plus "View my public profile".

Add SQL admin function review_creative(creative_id, approve, reason) (admins only) and, until the admin panel exists, document in the chat the one SQL line I can run in the Supabase SQL editor to make my own account admin and approve a creative.

Typecheck, lint, then tell me how to test the full wizard.
```

**Check:** create a second account as a creative, go through every step, submit. Make yourself admin and approve the creative with the SQL Cursor gives you. Try typing a phone number in the bio; it should be blocked.

---

## Step 6 — Home, search and creative profile

```
Read @docs/SCREENS.md (home, explore, creative profile), @docs/DESIGN_SYSTEM.md, @docs/DATABASE.md (search_creatives) and open design/screens/02-home.html, 03-explore.html, 05-creative-profile.html.

1. SQL: search_creatives(...) as in DATABASE.md (approved, accepting requests, not suspended, not blocked on the date for one-job-per-day creatives, serves the chosen governorate or travels if p_include_travel), returning card data: id, name, avatar, headline, main category, city, rating_avg, rating_count, jobs_done, median_reply_minutes, starting_price_usd, 3 portfolio image paths, badges. Sorts: top_rated (Bayesian avg, prior 4.5 weight 5), price_asc, price_desc, fastest_reply, newest. Paginated.
2. Home tab exactly like the mockup: area selector (opens location picker), greeting with first name, search field (tap → Explore focused), 8 category tiles from DB, dark trust banner with "How it works" bottom sheet, "Top rated near you" horizontal list (search_creatives with the user's area), "Plan by occasion" chips (→ Explore with event type).
3. Explore tab: search text, filter chips row (Filters sheet with category, area, date, price range, rating, travel switch), result count line with sort menu, CreativeCard list with infinite scroll, skeletons, empty state.
4. creative/[id].tsx public profile exactly like the mockup: cover from first portfolio image, back/share/save buttons, avatar overlap, name + verified badge, stats row, tags, segmented Portfolio/Packages/Reviews/About (reviews tab can show "No reviews yet" for now), lock notice, bottom bar "From $X" + "Request a quote" (navigates to request/[creativeId], build a placeholder screen). Full-screen portfolio gallery with swipe. Report profile action in About (writes to reports).
5. Favorites: heart toggles on cards and profile; a "Saved" list in the client Profile tab.
6. scripts/seed-demo.ts (run locally with a SUPABASE_SERVICE_ROLE_KEY from .env.local that is gitignored and NEVER imported by the app): creates ~12 approved demo creatives across different governorates and categories, with packages and portfolio images uploaded from design/placeholders/. Add a script to delete all demo users (marked with a demo flag in auth metadata).

Typecheck, lint, and tell me how to run the demo seed.
```

**Check:** Home shows demo creatives; Explore filters by area/date; profile looks like `design/screens/05-creative-profile.html`.

---

## Step 7 — Requests and quotes

```
Read @docs/PRODUCT_SPEC.md sections 5.1 (steps 2–3), 5.3 and 8, @docs/DATABASE.md (quote_requests, quotes, functions), @docs/SCREENS.md and open design/screens/06-request.html, 07-quote.html, 10-creative-dashboard.html, 11-send-quote.html.

1. Migration: quote_requests, quotes, notifications, booking_events-ready enums; RPCs create_quote_request (checks: client active, max open requests, creative approved/accepting, date not in the past, date free for one-job-per-day creatives), decline_request, send_quote (contact check on note and included items → returns {ok:false,error:'CONTACT_INFO_BLOCKED'} after recording; snapshots commission_rate with the returning-client rule; valid_until from 24/48/72), decline_quote, withdraw_quote. Attach enforce_contact_filter to quotes(note, included_items). Notifications rows for each event (i18n keys + params).
2. pg_cron jobs: expire_requests, expire_quotes, notify_expiring (6 h left). Enable pg_cron in a migration.
3. Client: request/[creativeId].tsx exactly like the mockup for on-site categories (occasion chips, date + start time pickers, hours stepper, governorate/city selects, package radios incl. Custom quote, budget bands from data/catalog.json rule, preset questions checklist, lock notice, bottom bar). Remote variant for remote categories (project type, deadline, deliverables quantity + formats, no location). Validate with zod.
4. Client Bookings tab: segmented Requests · Upcoming · Past; Requests list shows status pills and countdowns; tapping a quoted request opens quote/[id].tsx built exactly like the mockup, with Accept & pay button disabled for now ("Payments come in the next step").
5. Creative: Today dashboard like the mockup (earnings card can show $0 placeholders until payments exist; accepting-requests switch works; new requests with reply countdown; upcoming jobs placeholder), Requests tab (New · Quoted · Closed), and quote/send/[requestId].tsx like the mockup (Yes/No for each asked question, price input with live breakdown using commission preview, included items editor, delivery time, note with ContactSafeTextField and 200 counter, validity chips).
6. In-app notifications screen (bell icon) listing notifications, marking as read.

Typecheck, lint. Give me a two-phone test script (client on one device/browser, creative on another).
```

**Check:** as client, send a request; as creative, send a quote with a phone number in the note — it must be refused; send a clean quote; as client, see it with the correct deposit and balance numbers.

---

## Step 8 — Payments, escrow and bookings (mock payments first)

```
Read @docs/PAYMENTS.md completely, @docs/PRODUCT_SPEC.md sections 5–6, @docs/DATABASE.md (bookings, payments, ledger) and .cursor/rules/backend.mdc. Open design/screens/07-quote.html and 08-booking.html.

1. Migration: bookings (with code generator CH-xxxx), booking_events, payments, ledger_entries (+ deferred constraint trigger that the amounts of each txn_id sum to 0), refunds, payout_requests; views v_creative_balances, v_booking_money, v_platform_revenue_monthly. RLS: parties read their own bookings/payments/events; nobody writes directly.
2. Edge Functions in supabase/functions/: _shared/payments/provider.ts (interface from PAYMENTS.md), _shared/payments/mock.ts, payments-create, payments-webhook, payments-status, payments-reconcile (called by the reconcile job), mock-payment-callback. Choose provider with the PAYMENT_PROVIDER secret (default mock). Validate inputs with zod, verify the user's JWT.
3. SQL settle_payment(payment_id, provider_ref) exactly per PAYMENTS.md §3.1 (idempotent; deposit → confirmed + contact_unlocked_at + date block + close same-date requests/quotes as date_unavailable + notifications + system message placeholder; balance → paid_in_full). Job expire_unpaid_deposits and reconcile_pending_payments (pg_net call to payments-reconcile, authenticated with a secret header).
4. App: "Pay $X deposit with Whish" on the quote screen → payments-create → open redirectUrl with WebBrowser.openAuthSessionAsync → deep link creativehub://payment-return → payment-return.tsx "Confirming payment…" (Realtime subscription + polling) → success goes to booking/[id]. Build the dev-only mock page src/app/(dev)/mock-pay/[paymentId].tsx with Pay / Fail buttons.
5. booking/[id].tsx exactly like the mockup, role-aware: summary, Contact unlocked card (reads private_contacts through can_view_contact), payment progress, Pay balance button (same flow, kind balance), progress timeline from booking_events, report/cancel rows (cancel can be a placeholder until next step). Creative view shows "You receive $X" and their actions.
6. Update the creative dashboard and client Bookings tab with real bookings.
7. pgTAP tests: deposit settle (ledger sums, status, unlock), balance settle, webhook called twice = one ledger txn.

Deploy functions (`supabase functions deploy`), set secrets, push migrations, regenerate types, typecheck, lint, run tests. Then give me the full test script.
```

**Check:** client accepts the quote → mock pay page → Pay → booking shows **Confirmed**, phone numbers visible on both sides, the creative's calendar date is blocked. Pay the balance → "Paid in full". Try **Fail** → nothing is unlocked.

---

## Step 9 — Booking lifecycle: completion, cancellations, disputes, reviews

```
Read @docs/PRODUCT_SPEC.md sections 5–7 and 10, @docs/PAYMENTS.md sections 3.2–3.3 and 4, @docs/DATABASE.md (functions + jobs).

1. SQL: mark_delivered (remote), confirm_booking, complete_booking (release txn), cancel_booking (all cases from the spec table, computing refund/fee/creative share, creating refunds rows, strike for creative cancellations), open_dispute, respond_dispute, resolve_dispute (admin; split), and jobs send_balance_reminders, cancel_unpaid_balances, mark_onsite_done, auto_confirm_bookings, recompute_creative_stats. All times in Asia/Beirut.
2. App: Confirm job done button (client) on the booking when awaiting_confirmation, with the 72-hour auto-confirm countdown; Mark as delivered (creative, remote); booking/[id]/cancel.tsx that FIRST shows the exact amounts ("You'll get back $X, fee $Y" / "Karim receives $Z") from a preview RPC, then confirms; booking/[id]/dispute.tsx (reasons + description) and the creative's response view; banner on the booking when disputed.
3. Reviews: booking/[id]/review.tsx (stars, up to 3 tags, text via ContactSafeTextField), creative reply, show reviews on the profile Reviews tab with "Booked on Creative Hub", keep rating_avg/rating_count updated by trigger. Attach contact filter to reviews(body, creative_reply).
4. pgTAP tests for every cancellation row of PRODUCT_SPEC §7, dispute split, release, auto-confirm, and "ledger sums to zero" for all.

Push, deploy, regenerate types, typecheck, lint, run tests. Explain how to fast-forward time for testing (e.g. an admin-only SQL helper that moves a booking's dates into the past).
```

**Check:** tests pass. Using the time helper, a completed booking releases money to the creative (their available balance rises by price − 10%). Cancel 20 days before → client refund minus 5%; cancel 5 days before → the creative keeps the deposit minus commission.

---

## Step 10 — Chat and notifications

```
Read @docs/PRODUCT_SPEC.md sections 8 and 11, @docs/DATABASE.md (messages, notifications, push_tokens, chat bucket) and open design/screens/09-chat.html.

1. messages table + RLS (only the two parties of a booking with contact_unlocked_at; system messages sender_id null inserted by server functions), Realtime enabled, image attachments in the private chat bucket with signed URLs.
2. chat/[bookingId].tsx exactly like the mockup: header with call button (tel: link to the unlocked number), grouped days, bubbles, system messages, inline payment reminder card when balance is due, image picker attachments, read receipts ("Seen"), composer. Messages tab (client) and Inbox tab (creative): conversation list with last message and unread count.
3. Push notifications: register the Expo push token after login (ask permission at a good moment, not on first launch), save to push_tokens; a Database Webhook or trigger + Edge Function send-push that sends every new notifications row (and new chat messages to the other party) via the Expo push API in the user's language. Tapping a push opens the right screen (deep link in data).
4. Tab badges: unread messages and new requests counts.

Push, deploy, typecheck, lint. Explain how to test push on a real phone (Expo Go limitations if any, and the development build alternative).
```

**Check:** after a deposit, a system message appears in chat; messages arrive live on both phones; a push notification arrives when the app is closed.

---

## Step 11 — Creative wallet, payouts and calendar

```
Read @docs/PAYMENTS.md section 3.4 and 4, @docs/SCREENS.md (wallet, calendar) and open design/screens/12-wallet.html and 10-creative-dashboard.html.

1. SQL request_payout(amount) (≥ min_payout_usd, ≤ available, one open request at a time), mark_payout_sent, reject_payout, mark_refund_sent (admins), all with ledger txns and notifications.
2. wallet.tsx exactly like the mockup: available (Fraunces 40), Withdraw to Whish (sheet with amount, "Withdraw all", Whish number, confirm), processing notice, Held in escrow list with release dates, Activity list from the ledger (released, withdrawals, refunds, fees) with pagination, Statements (monthly CSV share).
3. Creative dashboard: real numbers (available, held, earned this month).
4. calendar.tsx: month view with booked days (status colors), manual block/unblock days (availability_blocks source manual), tap a day to see its jobs.

Push, typecheck, lint, pgTAP tests for payouts. Test script please.
```

**Check:** after a released booking, the wallet shows the amount available; request a withdrawal → it appears as processing; the available balance goes down.

---

## Step 12 — Admin panel (web)

```
Read @docs/PRODUCT_SPEC.md section 12, @docs/DATABASE.md (admin functions) and open design/screens/13-admin.html.

Build src/app/(admin)/ as a web-only area (redirect away on native and for non-admins), with the sidebar layout from the mockup (counts on Disputes, Verification, Payouts):
- Overview: KPI cards (booked value, platform revenue, held in escrow, active bookings) for a chosen month, payout requests table with Mark as sent (asks for the Whish reference), open disputes, verification queue with Approve/Reject (reason), flagged activity, platform rules summary.
- Bookings: search by code/name/phone, filters by status/date; detail with timeline, payments, ledger entries, parties, admin actions (cancel with custom split, force complete) — each asks for a note.
- Disputes: list + detail with both sides and the money held; resolve with a split slider + note.
- Verification: detail with signed-URL images of ID/selfie, full portfolio, packages; approve/reject.
- Payouts and Refunds: queues with Mark as sent / Reject.
- Users: search, profile, strikes list with remove, suspend/ban/reactivate.
- Moderation: flags list (filter by rule), reports list.
- Settings: edit platform_settings values with validation and confirmation.
- Revenue: monthly table from v_platform_revenue_monthly + CSV export.
Every admin action goes through an admin RPC that writes audit_log. Use the same design tokens; desktop layout min width 1280.

Typecheck, lint, and tell me how to open the admin panel in the browser.
```

**Check:** open the web version, log in with your admin account, go to `/admin`. Approve a creative, mark a payout as sent, resolve a test dispute; each action shows up in the audit log.

---

## Step 13 — Real Whish payments

**Before you start:** open a **Whish merchant/business account** and get their **Whish Pay API documentation and credentials**. Ask them the questions listed in `docs/PAYMENTS.md` §2. Put the documentation (PDF or text) in `docs/whish/`.

```
Read @docs/PAYMENTS.md and the Whish documentation in docs/whish/.

Implement supabase/functions/_shared/payments/whish.ts following the PaymentProvider interface exactly, using the Whish API as documented (create payment / hosted checkout, callback verification, status check). Keep all Whish-specific code in that file. Use secrets WHISH_API_URL, WHISH_CHANNEL (or merchant id), WHISH_SECRET, WHISH_WEBSITE_URL — adjust names to the docs. Amounts in USD if supported; if Whish only supports LBP for our account, stop and tell me before writing conversion logic.
Make payments-webhook verify Whish's callback and re-check status with Whish before settling. Add structured logs (no secrets). Add a test mode switch using Whish's sandbox if they have one.
Then: set secrets with `supabase secrets set`, deploy, and give me a step-by-step test with a real $1 payment.
```

**Check:** a real small payment from your Whish account confirms a test booking; the money appears in your Whish merchant account; the admin panel shows it as held.

---

## Step 14 — Arabic, polish and quality

```
Read .cursor/rules/ui.mdc and @docs/DESIGN_SYSTEM.md sections 6–9.

Go through every screen and:
1. Complete Arabic translations (natural Lebanese-friendly Modern Standard Arabic, not word-for-word), check RTL layout on every screen (icons flipped, alignment, numbers and phone numbers LTR), IBM Plex Sans Arabic applied.
2. Loading skeletons, empty states and error states with retry everywhere they're missing.
3. Accessibility labels on all icon buttons, touch targets ≥ 44, Dynamic Type up to 1.3×.
4. Haptics and pressed states per DESIGN_SYSTEM; calm success animation after payment.
5. Performance: FlashList for long lists, image sizes (request resized images via Supabase image transformations or thumbnails), memoization where lists re-render.
6. Compare each screen with its mockup in design/screens/ and list any differences you fixed.
Typecheck and lint.
```

---

## Step 15 — Launch preparation

```
Read @docs/PRODUCT_SPEC.md and .cursor/rules/project.mdc.

Prepare for launch:
1. Legal: Terms of Service and Privacy Policy screens (render markdown from docs/legal/, create draft files I'll give to a lawyer), accept terms at sign-up (already), and in-app **Delete account** (required by Apple/Google): soft-delete + anonymise, blocked while a booking is active or money is owed.
2. EAS: eas.json with development, preview and production profiles; app icons and splash from design (amber ring logo on paper background, generate sizes); versioning.
3. Sentry (sentry-expo / @sentry/react-native) for crash reporting, with PII scrubbing.
4. Security review: list every table and function with its RLS/grant, confirm no service key in the app bundle, confirm all money paths are server-side, rate-limit request creation and payments-create, check storage policies. Fix what's wrong and give me a report.
5. A production checklist in docs/LAUNCH.md: Supabase plan/backups, pg_cron enabled, secrets set, PAYMENT_PROVIDER=whish, remove dev routes from production builds, store listings text (EN/AR), screenshots list, support email.
Typecheck, lint.
```

---

## Fix-it prompt (use any time something breaks)

```
Something is wrong. What I did: [steps]. What I expected: [expected]. What happened: [what you saw / paste the error text or screenshot].
Read .cursor/rules/project.mdc and the relevant docs. Find the root cause (don't just hide the error), fix it, and tell me in plain language what was wrong and how to re-test.
```

## Review prompt (use after big steps)

```
Review the work from the last step against @docs/PRODUCT_SPEC.md, @docs/PAYMENTS.md, @docs/DATABASE.md and the mockups in design/. List: (1) rules not implemented or implemented differently, (2) security problems (RLS, functions callable by the wrong role, secrets), (3) money bugs (rounding, ledger not summing to zero, double settlement), (4) visual differences from the mockups. Then fix them one by one and summarize.
```
