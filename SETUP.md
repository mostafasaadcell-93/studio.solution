# ClientTalentLink — setup guide (Windows)

Everything is built: the app (client + creative), the web admin panel, the database with all
money rules, and test payments. This guide takes you from the zip to the app running on your phone.
Real Whish payments come later (section 6).

Time needed: about 45 minutes the first time.

---

## 1. Install the tools (once)

1. **Node.js LTS**: https://nodejs.org → download "LTS" → install with defaults.
2. **Git**: https://git-scm.com → install with defaults.
3. **Supabase CLI**: nothing to install globally. We run it with `npx supabase …` from the project folder
   (`npm install` in step 3 adds it).
4. **Expo Go** on your phone (App Store / Play Store).

## 2. Create the Supabase project

1. Go to https://supabase.com → sign up → **New project**.
   - Name: `creative-hub` · Region: **Frankfurt (eu-central-1)** · Save the database password somewhere safe.
2. Wait ~2 minutes for it to start.
3. **Project Settings → API**: copy the **Project URL** and the **anon public** key.
   Also copy the **service_role** key (secret: only for your computer, never in the app).
4. For testing, turn off email confirmation so sign-up logs you in immediately:
   **Authentication → Sign In / Providers → Email → turn off "Confirm email"**. (Turn it back on before launch.)
5. **Database → Extensions**: enable **pg_cron** and **pg_net**.
6. **Authentication → URL Configuration** (so "forgot password" and email links open the app):
   - **Site URL**: `creativehub://`
   - **Redirect URLs** → add all three: `creativehub://**`, `exp://**` (Expo Go while testing), `http://localhost:8081/**` (browser)
7. **Authentication → Email Templates**: paste our branded English/Arabic emails (they switch language automatically):
   - *Confirm signup* ← `supabase/templates/confirmation.html` · Subject: `Confirm your email · أكّد بريدك`
   - *Reset password* ← `supabase/templates/recovery.html` · Subject: `Reset your password · إعادة تعيين كلمة المرور`
   - *Change email address* ← `supabase/templates/email_change.html` · Subject: `Confirm your new email · أكّد بريدك الجديد`

## 3. Set up the project on your computer

Unzip `creative-hub`, open PowerShell **inside that folder** (Shift + right-click → "Open PowerShell window here"), then:

```
npm install
copy .env.example .env
notepad .env
```
Paste your **Project URL** and **anon key**, save, close.

Create `.env.local` the same way with one line:
```
SUPABASE_SERVICE_ROLE_KEY=paste-the-service-role-key
```
(Keep `EXPO_PUBLIC_SUPABASE_URL` in `.env`: the seed script reads both files.)

## 4. Put the database on Supabase

```
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase db push
```
`YOUR-PROJECT-REF` is the part of the URL before `.supabase.co`.
`db push` creates every table, rule, function and storage bucket (18 migrations).

Then set the server secrets and deploy the functions:
```
npx supabase secrets set PAYMENT_PROVIDER=mock CRON_SECRET=pick-a-long-random-string
npx supabase functions deploy payments-create
npx supabase functions deploy payments-webhook --no-verify-jwt
npx supabase functions deploy payments-reconcile --no-verify-jwt
npx supabase functions deploy payments-return --no-verify-jwt
npx supabase functions deploy send-push --no-verify-jwt
```

**Make yourself admin + add demo data:**
```
npm run seed:demo
```
This creates 12 approved demo creatives with photos and packages, 2 demo clients, and an admin.
Password for all: `demo-pass-123`.
- Admin: `admin@demo.creativehub.app`
- Clients: `client1@demo.creativehub.app`, `client2@demo.creativehub.app`
- Creatives: `creative1@demo.creativehub.app` … `creative12@demo.creativehub.app`

To make **your own** account an admin, run this in Supabase → SQL Editor (put your email):
```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'you@example.com');
```
Remove the demo data any time with `npm run seed:delete`.

**Already set up before December 2026? Turn on specialties:**
Supabase → **SQL Editor** → **New query** → paste all of `supabase/manual/2026-12-specialties.sql` → **Run**.
It adds the 6 new categories (PR, Marketing, Journalism, Advertising, Interior Design, AI Creator), about 230 specialties in English and Arabic, and gives the demo creatives a few each.
Safe to run twice. It also marks the two migrations as done, so `db push` won't repeat them.
Until you run it, the app still works; the specialty parts just stay hidden.

**Also run `supabase/manual/2026-12-account-lockout.sql`** the same way (if you set up before December 2026).
It makes deleted and banned accounts unable to sign in, and frees a deleted account's email so it can sign up again.

## 5. Run the app

```
npx expo start --go
```
(`--go` = open in **Expo Go**. Without it, the QR code is for a custom build. If you forget it, press `s` in that window to switch.)
- **Phone**: scan the QR code with Expo Go (Android) or the Camera app (iPhone). Phone and PC must be on the same Wi-Fi.
- **Browser**: press `w`. The **admin panel** is at `http://localhost:8081/admin` (log in as the admin first).

### Test the whole flow (two devices or phone + browser)
1. Browser: log in as `client1@demo...` → Explore → Karim Haddad → **Request a quote** → fill → Send.
2. Phone: log in as `creative1@demo...` → Today → **Send quote**.
3. Browser: Bookings → **Review quote** → **Pay deposit** → test page → **Simulate successful payment**.
   Phone numbers and chat unlock. Chat both ways.
4. Pay the balance the same way.
5. Admin (browser, `/admin` → Bookings → open the booking): **Move dates back** (enter the days until the job + 1),
   then **Run scheduled jobs now**. This simulates the event having happened.
6. Client: open the booking → **Confirm job done** → leave a review.
7. Creative: Wallet → **Withdraw to Whish**. Admin: Overview → **Mark as sent** with any reference.

### Scheduled jobs
The migrations schedule the jobs (expiries, reminders, auto-confirm, unpaid balances) with pg_cron.
Check in Supabase → **Integrations → Cron**. If the list is empty, pg_cron wasn't enabled before
`db push`: enable it and run `npx supabase db push` again (or run the `do $$ … cron.schedule …` block at the
end of `supabase/migrations/20261007000900_wallet_admin_search.sql` in the SQL editor).

### Push notifications + a real installable app
Expo Go can't receive push notifications, so build a real app once (free on EAS, takes ~15 min in the cloud):
```
npm install -g eas-cli
eas login
eas init                 (links the project and adds its projectId)
eas update:configure     (lets you ship fixes without a new build, see below)
eas build --profile preview --platform android
```
When it finishes, open the link on your Android phone and install the APK. iPhone builds need an Apple Developer account
($99/year): `eas build --profile preview --platform ios`.

Then in Supabase: **Database → Webhooks → Create**: table `notifications`, event **Insert**,
type **Supabase Edge Function** → `send-push`, add HTTP header `x-cron-secret` = your CRON_SECRET.
After `npm run push:strings`, redeploy `send-push` whenever you change notification texts.

**Shipping a fix without a new build:** `eas update --channel preview --message "fix chat"`. Phones get it the next
time the app opens twice. (Changes to `app.json` or new native packages still need a new build.)

## 6. Real Whish payments

The Whish code is written and tested (see `docs/PAYMENTS.md` §2b). You only need credentials.

1. Open a **Whish merchant account** (Whish Pay / business). Ask for: **channel**, **secret**, the **website URL** they register for you,
   and **sandbox** access. Also ask the questions in `docs/PAYMENTS.md` §2.
2. Compare their API docs with the table in `docs/PAYMENTS.md` §2b. If a name differs, it's a small edit in
   `supabase/functions/_shared/payments/whish.ts` (send me their docs and I'll do it).
3. Sandbox first:
   ```
   npx supabase secrets set PAYMENT_PROVIDER=whish WHISH_API_URL=https://lb.sandbox.whish.money/itel-service/api WHISH_CHANNEL=... WHISH_SECRET=... WHISH_WEBSITE_URL=...
   npx supabase functions deploy payments-create
   npx supabase functions deploy payments-webhook --no-verify-jwt
   npx supabase functions deploy payments-reconcile --no-verify-jwt
   npx supabase functions deploy payments-return --no-verify-jwt
   ```
   Testing in the browser too? Also set `APP_WEB_ORIGINS=http://localhost:8081`.
4. In the admin panel → Settings: **Payment provider = whish**.
5. Reconcile lost callbacks every 5 minutes. Run once in the SQL editor:
   ```sql
   select cron.schedule('reconcile_payments', '*/5 * * * *', $$
     select net.http_post(
       url := 'https://YOUR-PROJECT.supabase.co/functions/v1/payments-reconcile',
       headers := jsonb_build_object('x-cron-secret', 'YOUR_CRON_SECRET')
     ) $$);
   ```
6. Pay a deposit in the app. On the Whish sandbox page use phone **96170902894** and OTP **111111**.
   The booking should turn **Confirmed** within a few seconds.
7. Going live: switch `WHISH_API_URL` to `https://whish.money/itel-service/api` with your live channel/secret,
   set **Allow test payments = false**, and do one real $1 test.

## 7. Before launch (checklist)

- [ ] Lawyer reviews the Terms/Privacy drafts (`src/features/legal/content.ts`) and the escrow model.
- [ ] Supabase **Pro** plan (daily backups). Email confirmation **on**. Custom SMTP for emails (Supabase's built-in sender only allows a few emails per hour), e.g. Resend or Brevo: **Authentication → SMTP Settings**.
- [ ] Run the security check against your **test** project: `npm run check:security` (must say `0 failed`).
- [ ] `allow_mock_payments = false`, `payment_provider = whish`, real $1 test payment done.
- [ ] Run `npm run seed:delete` to remove demo users.
- [x] App icon + splash (`assets/images/`). Store texts and screenshots: `docs/STORE_LISTING.md` + the store kit zip.
- [ ] `eas build --profile production` for iOS and Android, then `eas submit`.
- [ ] Support email in the legal texts.

## 8. Put the admin panel and legal pages online (Vercel)

The web version of the app gives you the **admin panel** (`/admin`) and the public **privacy/terms pages**
the stores ask for. `vercel.json` is already set up.

1. Push the project to GitHub (private repo). `.env` and `.env.local` are ignored, so no keys get uploaded.
2. vercel.com → **Add New → Project** → import the repo.
3. **Environment Variables**: add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the same two from `.env`, nothing else).
4. Deploy. You get `https://creative-hub-xxx.vercel.app` (add your own domain later in Vercel → Domains).
5. Supabase → **Authentication → URL Configuration → Redirect URLs**: add `https://YOUR-SITE/**`.
6. If you use real Whish payments from the browser too: `npx supabase secrets set APP_WEB_ORIGINS=https://YOUR-SITE,http://localhost:8081`.

Store links: privacy `https://YOUR-SITE/legal/privacy`, terms `https://YOUR-SITE/legal/terms`. Admin: `https://YOUR-SITE/admin`.

## Commands

| Command | What it does |
|---|---|
| `npx expo start` | Run the app |
| `npm run typecheck` / `npm run lint` | Check the code |
| `npm test` | Contact-filter tests (TypeScript) |
| `npm run test:db` | Database money tests (needs a local Postgres; see `supabase/tests/run.sh`) |
| `npm run seed:demo` / `npm run seed:delete` | Add / remove demo data |
| `npm run push:strings` | Copy notification texts to the push function |
| `npm run e2e` | Browser tests: full booking with 3 people (see `e2e/README.md`) |
| `npm run check:security` | Logs in as demo users and tries ~100 attacks (needs demo data + test payments) |
| `npm run db:types` | Regenerate database types after schema changes |

## If something breaks
Use the **Fix-it prompt** at the bottom of `PROMPTS.md` (in Cursor or with me): what you did,
what you expected, what happened + the error text or a screenshot.
