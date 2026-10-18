# Browser tests (Playwright)

They click through the real app in Chrome, as three people at once (client, creative, admin).

**Use your TEST Supabase project only.** The tests create bookings and payouts.

## One-time setup
```
npx playwright install chromium
```

## Run
1. Make sure `.env` points to the **test** project, test payments are on (admin → Settings: Payment provider `mock`,
   Allow test payments `true`) and demo data is fresh:
   ```
   npm run seed:delete
   npm run seed:demo
   ```
2. Run:
   ```
   npm run e2e
   ```
   It starts the web app on http://localhost:8081 by itself (or reuses one that's running).

Results: `e2e/report/index.html` (open it in a browser). On failure you get a screenshot and a step-by-step trace:
`npx playwright show-trace test-results/<test>/trace.zip`.

## What's covered
| Test | Checks |
|---|---|
| `booking-flow.spec.ts` | request → quote → 30% deposit → contact unlock → chat both ways → 70% balance → admin fast-forward → confirm → review (phone number blocked) → $810 withdrawal → admin marks payout sent; no page errors |
| `public.spec.ts` | legal pages open without an account, expired reset link message, Arabic is right-to-left |

The booking test books Karim Haddad on the 20th of next month, so re-seed before running it again
(otherwise that date is already taken).
