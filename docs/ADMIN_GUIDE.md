# Admin guide

How to run ClientTalentLink day to day. The admin panel is the web app at `/admin` (log in with an admin account).
Every admin action is saved in the audit log.

> **Golden rule:** the app never moves real money by itself. Clients pay into your **Whish merchant account**.
> Payouts to creatives and refunds to clients are sent **by you from the Whish business app**, then recorded in
> the admin panel with the Whish reference. The panel tells you exactly who to pay and how much.

---

## 1. Daily routine (10 minutes, e.g. 10:00 AM and 6:00 PM)

| # | Where | What to do |
|---|---|---|
| 1 | **Overview** | Glance at the 4 numbers. "Held in escrow" should match what's waiting in Whish for jobs not finished yet |
| 2 | **Verification** | Approve or reject new creatives (aim for under 24 hours: the app promises it) |
| 3 | **Payouts** | Send each request from the Whish business app → **Mark as sent** with the Whish reference |
| 4 | **Refunds** | Same as payouts, but to the client |
| 5 | **Disputes** | Reply to new disputes within 24 hours |
| 6 | **Moderation** | Check new flags and reports |

You also get in-app notifications (bell icon on your admin account) for: new verification, new dispute,
payout requested, refund to send, user suspended, ID document changed.

## 2. Verifying a creative

**Verification → open the creative.** ID photos open with private 60-second links (refresh the page if they expire).

Approve only if ALL are true:
- [ ] ID front and back are readable, not expired, and the name matches the profile name.
- [ ] The selfie is the same person as the ID photo.
- [ ] At least 6 portfolio photos, and they look like real work by one person (not stock photos or someone else's Instagram).
- [ ] **No contact info in photos**: no phone numbers, @handles, logos with numbers or QR codes (watermarks included).
- [ ] Packages make sense (prices and descriptions are real, no contact details).
- [ ] The Whish number looks like a Lebanese mobile number.

**Reject** with a clear reason the creative can fix, e.g. *"Photo 3 has your Instagram handle in the corner. Please remove it and resubmit."*
They get notified and can resubmit.

**"ID document changed" alert** = an approved creative uploaded a new ID. Open their verification page and check
it again. If it doesn't match, suspend them (Users) until it's sorted.

## 3. Sending payouts (creative withdraws)

1. **Payouts** (or Overview → Payout requests) shows: creative, Whish number, amount, date.
2. In the **Whish business app**, send exactly that amount to that number.
3. Copy the Whish transaction reference → back in the panel → **Mark as sent** → paste the reference → Confirm.
4. The creative is notified and their wallet shows the payout as sent.

If something's wrong (wrong number, suspicious account): **Reject** with a reason. The money goes back to their
available balance.

## 4. Sending refunds

**Refunds** lists what each client should get back (after cancellations, unpaid balances or disputes).
Send it from Whish to the client's number, then **Mark as sent** with the reference. Same as payouts.

## 5. Handling a dispute

Clients can open a dispute from the job date until auto-confirm (72 hours after the job). Opening a dispute
**freezes** the money: nothing is released until you decide.

1. **Disputes → open it.** Read the client's reason and the creative's response. Open the booking to see the timeline
   and the chat if needed.
2. If needed, call both (you can see their numbers in Users).
3. Decide the split of the held money:

| Situation | Usual decision |
|---|---|
| Creative didn't show up | **Full refund** to the client, and add a strike to the creative (Users → the creative → **Add strike**) |
| Job done, client just unhappy with style | **Full release** to the creative |
| Partly delivered / very late / missing deliverables | **Custom split**, e.g. refund 30–50% |
| Remote job never delivered | Full refund |

4. Enter the refund amount (the panel shows the creative's part and the platform fee before you confirm), add a short
   note (both parties see it) → **Resolve**.
5. If there's a refund, it appears in **Refunds**: send it from Whish.

Commission is only taken on the part that goes to the creative.

## 6. Cancelling a booking yourself

**Bookings → open → Cancel with a custom split** when something unusual happens (both agree to cancel, an emergency, fraud).
Choose how much goes back to the client; the rest goes to the creative (minus commission).
**Force complete** releases everything to the creative (use only if the client confirmed outside the app, e.g. by phone).

## 7. Users, strikes and suspensions

- Contact-sharing attempts before the deposit are blocked automatically. 1st time = warning, then 1 strike each time
  (within 90 days). **3 strikes = automatic suspension** (hidden from search, can't send requests or quotes).
- **Users → open a user**: see strikes, **Add strike** (with a reason they'll see), remove a strike (if it was a false alarm), **Suspend**, **Ban** or **Reactivate**.
- **Moderation → Reports**: users reporting profiles or chats. Read the details, act in Users if needed, then **Close**.

Suggested policy: suspend for fake profiles, ID mismatch or harassment; ban for fraud or repeat offenders.

## 8. Settings (rules that move money)

**Settings** changes apply to **new** quotes and bookings (commission is fixed on each quote when it's sent).
Change them rarely, and tell your users first.

| Setting | Default | Notes |
|---|---|---|
| Commission / Returning client | 10% / 5% | Max 50% |
| Deposit | 30% | |
| Balance due before job | 3 days | |
| Auto-confirm after | 72 hours | |
| Free cancellation until / fee | 14 days / 5% | |
| Minimum payout | $20 | |
| Payment provider | mock | Switch to `whish` when Whish is live |
| Allow test payments | true | **Set to false before launch** |
| Minimum app version | 1.0.0 | Raise it to force everyone to update (see below) |
| App Store / Google Play link | empty | Paste once the app is live (used by the update screen) |

**Forcing an update:** after releasing a store version that changes money or booking rules, set
**Minimum app version** to that version (e.g. `1.1.0`). Phones on older versions see an "Update now" screen.
Only do this once the new version is live in both stores.

## 9. Revenue and accounting

**Revenue** shows booked value and your commission per month. **Export CSV** for your accountant.
The money in your Whish merchant account = your commission + money still held for upcoming jobs + payouts/refunds
not sent yet. The Overview numbers let you check it adds up.

## 10. Test tools (only while test payments are allowed)

On a booking page: **Move dates back** (pretend the job already happened) and **Run scheduled jobs now**.
They're refused automatically once **Allow test payments** is false.

## 11. Security habits

- Use a strong, unique password for admin accounts. Only make people admin with the SQL in SETUP.md §4.
- Never share the Supabase **service_role** key or the database password, and never put them in the app.
- After any database change, run `npm run check:security` against the **test** project.
