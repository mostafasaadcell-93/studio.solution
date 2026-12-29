# Launching ClientTalentLink on Google Play

Your Play account is a **personal account made after Nov 2023**, so Google requires a
**closed test with at least 12 testers, opted in for 14 days in a row**, before you can
apply for production. Internal testing does not count. Plan about 3 weeks for the first launch.

## Part A — Build the app (on your PC, once)

```powershell
git clone https://github.com/mostafasaadcell-93/studio.solution creative-hub
cd creative-hub
npm install
npx eas-cli@latest login            # your expo.dev account (make one if needed)
npx eas-cli@latest init             # links the project to your Expo account; say yes
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value https://rpkfcnrrzxxzahxrsmzi.supabase.co --visibility plaintext
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value PASTE-ANON-KEY --visibility plaintext
npx eas-cli@latest build --platform android --profile production
```
- Only the **anon** key. Never the service_role key.
- When asked "Generate a new Android Keystore?" say **yes**. EAS keeps it safe; every update must use it.
- The build runs in Expo's cloud (~15–25 min) and gives you a link to an **.aab** file. Download it.
- Commit the change `eas init` makes to `app.json` (the project id) and push.

## Part B — Play Console

1. **Create app**: name *ClientTalentLink*, default language English, App, Free.
2. **Set up your app** (Dashboard checklist). Texts are in `docs/STORE_LISTING.md`:
   - Privacy policy: `https://studiosolution.vercel.app/legal/privacy`
   - App access: "Some functionality is restricted" → give a demo login (`client1@demo.creativehub.app` / `demo-pass-123`) and a creative one (`creative1@demo.creativehub.app`).
   - Ads: No. Content rating questionnaire: users interact / chat → Teen.
   - Target audience: 18+. Government app: No. Financial features: none (payments are for real-world services via Whish).
   - Data safety: answers in `docs/STORE_LISTING.md` §5. Account deletion URL: `https://studiosolution.vercel.app/legal/delete-account`.
   - Store listing: short + full description, icon 512×512, feature graphic 1024×500, at least 2 phone screenshots (store kit zip).
   - Countries: Lebanon.
3. **Testing → Closed testing → Create track** → Testers: make a Google Group (or email list) with **15–20 Android users** (more than 12 in case some drop out).
4. **Create release** → upload the .aab → release notes → **Send for review**.
5. When approved, share the **opt-in link** with your testers. Each tester must open it, tap **Become a tester**, then install from Play. They must **stay opted in for 14 days**.
6. After 14 days with 12+ testers: Dashboard → **Apply for production** → answer the questions.
7. Once approved: **Production → Create release** → promote the same build → review (usually a few days).

## Updates later
- Code-only changes: `npx eas-cli@latest update --channel production` (no Play review).
- New native features / version: run the build again (version code goes up by itself), upload to Play.

## Before the public (production) launch
- [ ] Real Whish merchant credentials (SETUP.md §6). Until then payments are test-only.
- [ ] Custom email sender (Resend/Brevo) in Supabase → SMTP, then turn "Confirm email" back on.
- [ ] Real support email in the legal texts (replace the placeholders).
- [ ] A lawyer reviews `src/features/legal/content.ts`.
- [ ] `supabase/manual/2026-12-account-lockout.sql` has been run.
- [ ] GitHub repo set to private.
