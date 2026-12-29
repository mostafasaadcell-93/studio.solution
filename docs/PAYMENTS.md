# Payments, escrow and payouts

Read with `docs/PRODUCT_SPEC.md` §6–7. Money correctness matters more than anything else in this app.

## 1. Principles

1. **The app never moves money.** The app asks the server to *start* a payment. Only the server (Edge Functions + `SECURITY DEFINER` Postgres functions) records that money arrived, was released, refunded or paid out.
2. **Never trust the redirect.** A payment is successful only after the server confirms it with Whish (callback verified + status check). The app then reads the result from the database.
3. **Idempotent.** Every callback/webhook and every job can run twice without double-counting (unique constraints on `payments.provider_ref` and on ledger `(txn_id, account, user_id)`).
4. **Double-entry ledger.** Every money event writes a set of `ledger_entries` rows sharing one `txn_id` whose amounts **sum to zero**. Balances are always computed from the ledger, never stored.
5. **All amounts in USD `numeric(12,2)`.** No floats anywhere (in TypeScript use integer cents or a decimal library for display math; the database does the real math).

## 2. Provider abstraction

`supabase/functions/_shared/payments/provider.ts`

```ts
export interface PaymentProvider {
  name: 'whish' | 'mock';
  /** Create a hosted payment and return where to send the user. */
  createPayment(input: {
    paymentId: string;          // our payments.id (uuid)
    externalNo: number;         // payments.external_no — numeric merchant reference (Whish externalId)
    amountUsd: string;          // "360.00"
    description: string;        // "ClientTalentLink deposit CH-2481"
    successUrl: string;         // deep link back into the app
    failureUrl: string;
    callbackUrl: string;        // our payments-webhook function URL
  }): Promise<{ redirectUrl: string; providerRef: string }>;
  /** Ask the provider for the real status (used by webhook and by the reconcile job). */
  getStatus(providerRef: string): Promise<'pending' | 'succeeded' | 'failed' | 'expired'>;
  /** Validate an incoming callback (signature/secret) and extract the reference. */
  parseCallback(req: Request): Promise<{ providerRef: string } | null>;
}
```

- `PAYMENT_PROVIDER=mock|whish` (Edge Function secret) chooses the implementation.
- **MockProvider** (build this first, used until Whish credentials arrive): `redirectUrl` points to an in-app route `/(dev)/mock-pay/[paymentId]` showing the amount with **Pay** / **Fail** buttons that call the `mock-payment-callback` function. Disabled when `APP_ENV=production`.
- **WhishProvider**: implemented from the documentation Whish gives you with your merchant account (their Whish Pay merchant API uses credentials such as a channel/merchant id, a secret, and your registered website URL, and a hosted checkout that the customer confirms in the Whish app). Keep all Whish specifics inside this one file.

### 2b. Whish implementation (built, tested against a fake Whish server)

Built from the API shape used by public Whish Pay integrations. **Compare with the docs Whish sends you** and adjust only `whish.ts` if anything differs.

| Item | Value |
|---|---|
| Base URL | sandbox `https://lb.sandbox.whish.money/itel-service/api` · production `https://whish.money/itel-service/api` |
| Headers | `channel`, `secret`, `websiteUrl` (all from Whish) |
| Create checkout | `POST /payment/whish` `{ amount, currency: "USD", invoice, externalId, successCallbackUrl, failureCallbackUrl, successRedirectUrl, failureRedirectUrl }` → `data.collectUrl` |
| Status | `POST /payment/collect/status` `{ currency, externalId }` → `data.collectStatus` (`success` = paid) |
| Envelope | `{ status: true, data }` on success, `{ status: false, dialog: { message } }` on errors |
| Sandbox payer | phone `96170902894`, OTP `111111` (success; any other OTP fails) |

How we use it:
- `externalId` must be a whole number → `payments.external_no` (sequence from 100001), stored as `provider_ref`.
- Callback URLs are our `payments-webhook?ref=<externalId>`. Callbacks are **not trusted**: the webhook always asks `collect/status` before settling, so a fake callback can't mark anything paid. `payments-reconcile` (every 5 min) settles payments whose callback got lost.
- Redirect URLs go through `payments-return` (an https page that forwards to the app deep link and only allows `creativehub://`, `exp://` and origins in `APP_WEB_ORIGINS`).
- Tests: `supabase/functions/_shared/payments/whish.test.ts` (request shape) + a full local run: checkout → early callback ignored → reconcile settles → duplicate callback no-op → ledger balanced.

### Questions to ask Whish when opening the merchant account
- Can we collect in **USD**? (If not, we add an LBP conversion step.)
- Hosted checkout / redirect flow for mobile apps, and the callback (webhook) format + how to verify it.
- Status-check endpoint for a payment.
- Refund API? Payout/disbursement API to a Whish wallet? (If yes, admin "mark as sent" becomes a button that actually sends.)
- Fees per transaction and settlement timing.
- Any rules for platforms that hold funds for a third party (escrow) — confirm with Whish and a local accountant/lawyer before launch.

## 3. Flows

### 3.1 Pay deposit or balance
1. App calls Edge Function `payments-create` with `{ quoteId }` (deposit) or `{ bookingId }` (balance).
2. Function (service role) validates: caller is the client, quote valid / booking in the right status, amount computed **on the server**. For a deposit it creates the booking in `awaiting_deposit` (with snapshot of price, rates, dates). Inserts `payments` row `pending`. Calls `provider.createPayment`. Returns `redirectUrl`.
3. App opens `redirectUrl` with `expo-web-browser` (`openAuthSessionAsync`) and returns via deep link `creativehub://payment-return?paymentId=…`.
4. App shows "Confirming payment…" and **subscribes (Realtime) to its `payments` row**; also polls `payments-status` every 3 s for up to 60 s.
5. Whish calls `payments-webhook` → `parseCallback` → `getStatus` → if `succeeded`, call SQL `settle_payment(payment_id, provider_ref)` which, in one transaction:
   - marks payment `succeeded`,
   - writes ledger `txn` (see §4),
   - moves booking `awaiting_deposit → confirmed` (sets `contact_unlocked_at`, blocks date, closes same-date requests if the creative has one-job-per-day) or `confirmed → paid_in_full`,
   - inserts `booking_events` + notifications + a system chat message ("Deposit paid. Chat and phone numbers are now unlocked.").
6. `failed/expired` → payment marked; for a deposit the booking becomes `expired_unpaid_deposit`.
7. Job `reconcile_pending_payments` (every 5 min) calls `getStatus` for payments `pending` older than 2 min and settles them — this covers lost webhooks.

### 3.2 Release (job completed)
`complete_booking(booking_id, by)` — by client confirm, auto-confirm job, or admin. Writes the release txn. Booking → `completed`.

### 3.3 Cancellation / dispute resolution
`cancel_booking(booking_id, actor, reason)` and `resolve_dispute(dispute_id, client_refund_usd, note)` compute amounts per PRODUCT_SPEC §7, write the txn, create a `refunds` row (`pending`) when the client is owed money, and move the booking to its final status.

### 3.4 Payout (creative withdraws)
1. Creative requests amount (≥ $20, ≤ available). `request_payout(amount)` writes txn `creative_available → payouts_pending` and a `payout_requests` row `requested`.
2. Admin sends the money from the **Whish business app**, then clicks **Mark as sent** with the Whish reference → `mark_payout_sent(id, reference)` writes txn `payouts_pending → external`.
3. **Reject** → `reject_payout(id, reason)` reverses back to `creative_available`.

### 3.5 Refund to client
`refunds` rows created by §3.3. Admin sends via Whish and clicks **Mark as sent** → txn `refunds_payable → external`.

## 4. Ledger

Table `ledger_entries(id, txn_id, booking_id?, account, user_id?, amount_usd, entry_type, created_at, created_by)`.

Accounts (`account` enum):

| account | user_id | meaning |
|---|---|---|
| `external` | null | outside world (Whish). Money in is negative here, money out positive |
| `escrow` | null | client money held for bookings (use `booking_id` to see per booking) |
| `creative_available` | creative | released money the creative can withdraw |
| `payouts_pending` | creative | requested payouts not yet sent |
| `platform_revenue` | null | commission and fees |
| `refunds_payable` | client | money owed back to a client, not yet sent |

Entries per event (positive = account increases):

| Event | Rows |
|---|---|
| Deposit/balance received $X | `external −X`, `escrow +X` |
| Release (price P, commission C, all paid) | `escrow −P`, `creative_available(creative) +(P−C)`, `platform_revenue +C` |
| Client cancels ≥ 14 days, paid X, fee F=5%·X | `escrow −X`, `refunds_payable(client) +(X−F)`, `platform_revenue +F` |
| Client cancels < 14 days, deposit D, paid X | `escrow −X`, `creative_available +(D−c·D)`, `platform_revenue +c·D`, `refunds_payable +(X−D)` (if > 0) |
| Creative cancels, paid X | `escrow −X`, `refunds_payable +X` |
| Dispute split: client R, creative rest K=X−R | `escrow −X`, `refunds_payable +R`, `creative_available +(K−c·K)`, `platform_revenue +c·K` |
| Payout requested A | `creative_available −A`, `payouts_pending +A` |
| Payout sent A | `payouts_pending −A`, `external +A` |
| Payout rejected A | `payouts_pending −A`, `creative_available +A` |
| Refund sent R | `refunds_payable −R`, `external +R` |

A check constraint / trigger enforces `sum(amount_usd) = 0` per `txn_id` (deferrable, checked at commit).

Views: `v_creative_balances(creative_id, available, held, pending_payout)`, `v_booking_money(booking_id, paid, held, released, refunded)`, `v_platform_revenue_monthly`.

"Held" for a creative = their future share of money currently in escrow for their bookings (for display only).

## 5. Where the platform's profit goes

All client payments land in the **platform's Whish merchant account**. Creatives' shares leave it through payouts; client refunds leave it through refunds. What remains is the platform's revenue (the `platform_revenue` account), which the owner withdraws from Whish normally. The admin "Revenue" page shows this number per month so it can be reconciled with the Whish statement.
