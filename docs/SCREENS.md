# Screens and routes (Expo Router)

Mockup file names (◆) refer to `design/screens/`. Screens without a mockup follow the same components and patterns.

```
src/app/
  _layout.tsx                 fonts, i18n, providers (QueryClient, Auth, BottomSheet, Toast)
  index.tsx                   redirect by auth + role
  (auth)/
    welcome.tsx               ◆ 01-welcome — role choice, language toggle
    sign-up.tsx               email, password, full name, phone (+961), accept terms
    sign-in.tsx
    forgot-password.tsx
  (onboarding)/
    client.tsx                area (governorate → city) → done
    creative/                 wizard, progress bar, can resume later
      basics.tsx              headline, bio, years, languages
      categories.tsx          up to 3 categories
      areas.tsx               base city, governorates served, travels toggle, one-job-per-day
      portfolio.tsx           ≥ 6 images, reorder, captions
      packages.tsx            ≥ 1 package per chosen category
      payout.tsx              Whish phone number
      verify.tsx              ID front/back + selfie (camera or library)
      submitted.tsx           "We're reviewing your profile" (usually < 24 h)
  (client)/                   tabs: Home · Explore · Bookings · Messages · Profile
    home.tsx                  ◆ 02-home
    explore.tsx               ◆ 03-explore — search + filter chips + results; filters sheet
    bookings/index.tsx        segmented: Requests · Upcoming · Past
    messages/index.tsx        conversations (unlocked bookings only)
    profile/index.tsx         account, saved creatives, language, help, terms, delete account
  (creative)/                 tabs: Today · Requests · Calendar · Inbox · Wallet
    today.tsx                 ◆ 10-creative-dashboard
    requests/index.tsx        New · Quoted · Declined/expired
    calendar.tsx              month view; booked days, manual blocks
    inbox/index.tsx
    wallet.tsx                ◆ 12-wallet
    profile/edit.tsx          edit everything from onboarding (re-verification only if ID changes)
  location-picker.tsx         ◆ 04-location (modal) — used by home, explore, onboarding, request
  creative/[id].tsx           ◆ 05-creative-profile (public profile)
  creative/[id]/portfolio.tsx full-screen gallery with swipe
  request/[creativeId].tsx    ◆ 06-request (on-site) — remote variant: project type, deadline, deliverables
  quote/[id].tsx              ◆ 07-quote (client view: accept & pay / decline)
  quote/send/[requestId].tsx  ◆ 11-send-quote (creative)
  booking/[id].tsx            ◆ 08-booking — role-aware (client and creative see their actions)
  booking/[id]/cancel.tsx     shows the exact refund/fee before confirming
  booking/[id]/dispute.tsx    reason + description; creative response view
  booking/[id]/review.tsx     stars, tags, text
  chat/[bookingId].tsx        ◆ 09-chat
  payment-return.tsx          deep link target: "Confirming payment…" → result
  notifications.tsx
  (dev)/ui.tsx                component gallery (dev only)
  (dev)/mock-pay/[paymentId].tsx  mock payment page (dev only)
  (admin)/                    WEB ONLY, admins only — ◆ 13-admin
    _layout.tsx               sidebar layout
    index.tsx                 overview
    bookings/index.tsx, bookings/[id].tsx
    disputes/index.tsx, disputes/[id].tsx
    verification/index.tsx, verification/[id].tsx
    payouts.tsx
    refunds.tsx
    users/index.tsx, users/[id].tsx
    moderation.tsx
    settings.tsx
    revenue.tsx
```

## Screen notes

- **Home (client)** — area selector (opens location picker), greeting, search field (tapping opens Explore focused), 8 category tiles (4×2), trust banner (dark card), "Top rated near you" horizontal tiles, "Plan by occasion" chips (open Explore with event type).
- **Explore** — filters: category, governorate/city, date, price range, rating, "include creatives who travel". Sort: Top rated · Price low→high · Fastest reply · Newest. Infinite scroll, 20 per page. Empty state suggests widening area/date.
- **Creative profile** — cover = first portfolio image; avatar overlaps the sheet edge; name + verified badge; headline; city + travels; stats row (rating/reviews · jobs done · reply time); tags; segmented Portfolio/Packages/Reviews/About; lock notice "Phone and chat unlock after your deposit"; bottom bar "From $X" + **Request a quote**. Report link in About.
- **Request** — see PRODUCT_SPEC §5. Package radio includes "Custom quote". Budget bands per `data/catalog.json`. Questions from the category (checkboxes). Lock notice. Bottom: **Send request** + "Free to ask. You only pay if you accept a quote."
- **Quote (client)** — price (Fraunces), expiry pill, job summary with thumbnail, included list (✓ items, ✕ for "no" answers, "· you asked" tags), note from creative, breakdown (Total, Deposit today 30%, Balance due date), dark "How your money is protected" card (3 steps), cancellation line with the exact date, bottom **Pay $X deposit with Whish** + "Decline quote".
- **Booking** — header code + status; summary card; **Contact unlocked** card (success soft) with phone + Call + Chat (only after unlock); Payment card with progress bar, "Held safely by ClientTalentLink", **Pay balance** + due date; Progress timeline (7 steps); Report a problem; Cancel booking with the current policy line. Creative variant shows: You receive $X, Mark as delivered (remote), Cancel (with strike warning).
- **Chat** — header with avatar, job line, call button; system messages centered in success-soft; payment reminder card inline; image attachments; composer with + / text / amber send.
- **Creative dashboard** — greeting, dark earnings card (available + Withdraw, held in escrow, earned this month), "Accepting new requests" switch, New requests (full card for the most urgent, compact rows for others, reply countdown), Upcoming jobs with date blocks and status pills.
- **Send quote** — request summary, the client's questions as Yes/No segmented, big price input, live breakdown (client pays / fee / you receive + returning-client note), included items (editable list + delivery time select), note with counter and filter helper, validity chips, bottom **Send quote · $X**.
- **Wallet** — available (Fraunces 40) + **Withdraw to Whish** + Whish number; processing payout notice; Held in escrow list with release dates; Activity list (released, withdrawals).
- **Admin overview** — sidebar with counts; 4 KPI cards (revenue card dark with amber number); Payout requests table with **Mark as sent**; Open disputes; Verification queue with Approve/Reject; Flagged activity; Platform rules summary with Edit.
