# Store listing kit (App Store + Google Play)

Everything you paste into App Store Connect and Google Play Console. Screenshots are in
`creative-hub-store-kit.zip` (English + Arabic, both store sizes). Character limits are noted; all texts fit.

---

## 1. Names and short texts

| Field | English | Arabic |
|---|---|---|
| App name (30) | ClientTalentLink | ClientTalentLink |
| iOS subtitle (30) | Book creatives in Lebanon | احجز مبدعين في لبنان |
| Play short description (80) | Book photographers, videographers and designers in Lebanon. Pay safely. | احجز مصوّرين وصانعي فيديو ومصمّمين في لبنان وادفع بأمان. |
| iOS promotional text (170) | Find verified photographers, videographers, editors and designers across Lebanon. Pay a 30% deposit with Whish; we hold your money until the job is done. | اعثر على مصوّرين وصانعي فيديو ومحرّرين ومصمّمين موثّقين في كل لبنان. ادفع عربون 30% عبر Whish، ونحتفظ بأموالك حتى إنجاز العمل. |

**iOS keywords (100, comma-separated, no spaces):**
- EN: `photographer,videographer,wedding,lebanon,beirut,drone,editor,designer,booking,freelance,photo,video`
- AR: `مصور,تصوير,فيديو,عرس,لبنان,بيروت,مونتاج,تصميم,حجز,درون,مناسبات`

## 2. Full description (4000)

### English
```
Book Lebanon's best creatives — and pay safely.

ClientTalentLink connects you with verified photographers, videographers, editors, designers, filmmakers, drone operators, content creators and motion designers in all 9 governorates of Lebanon.

HOW IT WORKS
• Ask for free: send a request with your date, place and budget. Creatives reply with a clear quote.
• Book with 30%: pay the deposit with Whish to confirm. Phone numbers and chat unlock right away.
• Pay the rest 3 days before: the remaining 70% is due 3 days before your event.
• Your money is protected: we hold it until the job is done, then release it to the creative.

WHY CLIENTTALENTLINK
• Verified profiles: every creative passes an ID check before appearing.
• Real reviews: only clients who booked through the app can review.
• Clear cancellation rules: you always see the exact refund before you cancel.
• Problems? Open a dispute and our team steps in.
• English and Arabic.

FOR CREATIVES
• Get requests from clients across Lebanon.
• Send quotes in seconds with a live breakdown of what you receive.
• Manage your calendar and block days off.
• Get paid to your Whish wallet after every job.

ClientTalentLink is made in Lebanon, for Lebanon.
```

### Arabic
```
احجز أفضل المبدعين في لبنان وادفع بأمان.

يربطك ClientTalentLink بمصوّرين وصانعي فيديو ومحرّرين ومصمّمين وصنّاع أفلام ومشغّلي درون وصنّاع محتوى ومصمّمي موشن موثّقين في كل المحافظات اللبنانية التسع.

كيف يعمل
• اطلب مجانًا: أرسل طلبًا بالتاريخ والمكان والميزانية، ويردّ المبدعون بعرض سعر واضح.
• احجز بـ30%: ادفع العربون عبر Whish لتأكيد الحجز، فتُفتح أرقام الهاتف والدردشة فورًا.
• ادفع الباقي قبل 3 أيام: يُستحق الـ70% المتبقي قبل مناسبتك بثلاثة أيام.
• أموالك محمية: نحتفظ بها حتى إنجاز العمل ثم نحوّلها إلى المبدع.

لماذا ClientTalentLink
• ملفات موثّقة: يجتاز كل مبدع التحقق من الهوية قبل ظهوره.
• تقييمات حقيقية: لا يقيّم إلا من حجز عبر التطبيق.
• قواعد إلغاء واضحة: ترى قيمة الاسترداد بالضبط قبل أن تلغي.
• مشكلة؟ افتح نزاعًا ويتدخّل فريقنا.
• بالعربية والإنجليزية.

للمبدعين
• استقبل طلبات من عملاء في كل لبنان.
• أرسل عروض الأسعار في ثوانٍ مع تفصيل فوري لما ستستلمه.
• نظّم تقويمك وأغلق الأيام التي لا تعمل فيها.
• استلم أرباحك على محفظة Whish بعد كل عمل.

صُنع في لبنان، للبنان.
```

## 3. Categories, rating, links

| Field | Value |
|---|---|
| Primary category | Lifestyle (iOS) · Lifestyle (Play) |
| Secondary (iOS) | Photo & Video |
| Age rating | 12+ (iOS: chat between users) · Play: Teen / "Users interact" |
| Price | Free |
| Availability | Lebanon only (v1) |
| Privacy policy URL | `https://studiosolution.vercel.app/legal/privacy` |
| Account deletion URL (Play) | `https://studiosolution.vercel.app/legal/delete-account` |
| Terms URL | `https://studiosolution.vercel.app/legal/terms` |
| Support URL | `https://studiosolution.vercel.app/legal/how-it-works` + a real support email in the legal texts |

## 4. Screenshots (in the store kit zip)

| Store | Size | Folder |
|---|---|---|
| App Store, iPhone 6.9"/6.7" (required) | 1290 × 2796 | `appstore/en`, `appstore/ar` |
| Google Play, phone | 1080 × 1920 | `play/en`, `play/ar` |

Order: 1 Home · 2 Explore · 3 Profile · 4 Quote · 5 Booking (money protected) · 6 Chat · 7 Creative dashboard · 8 Wallet.
Upload the `ar` set as the Arabic localization. Play also needs a **feature graphic 1024 × 500** (`play/feature-graphic.png`) and the **512 × 512 icon** (`play/icon-512.png`).

## 5. App privacy (App Store "nutrition label") and Play "Data safety"

Collected and **linked to the user**, not used for tracking, no data sold:

| Data | Why |
|---|---|
| Name, email, phone number | Account, bookings, contact after deposit |
| Photos (profile, portfolio, chat images) | App functionality |
| Government ID + selfie (creatives only) | Identity verification (fraud prevention) |
| Messages (chat), reviews | App functionality |
| Purchase history (bookings, payments) | App functionality, accounting |
| User ID, device push token | Notifications |
| Coarse location (only to suggest a city; **not stored**) | Declare "not collected" on iOS if only used on-device; on Play declare "Approximate location, processed ephemerally" |

- Data is encrypted in transit (HTTPS). Users can delete their account in the app (clients: Profile → Delete account; creatives: Edit profile → Delete account).
- Payment is processed by Whish; the app never sees card or wallet credentials.

## 6. Notes for the App Store reviewer (paste in "App Review Information")

```
ClientTalentLink is a marketplace for booking real-world creative services (photography, videography, design) in Lebanon. Payments are for services performed outside the app, so they use Whish (a Lebanese payment provider) and not In-App Purchase (guideline 3.1.3(e) / 3.1.5).

Test accounts (password for both: demo-pass-123):
• Client: client1@demo.creativehub.app
• Creative: creative1@demo.creativehub.app

To try a booking: as the client open Explore → any creative → Request a quote. As the creative, open Today → Send quote. As the client, Bookings → Review quote → Pay deposit. Test payments are enabled on this build, so no real money moves.

User safety: contact details are filtered before booking; users can report profiles (About → Report profile) and chats (flag icon → Report this chat); admins review reports, can suspend users, and resolve disputes. Account deletion: Profile → Delete account (creatives: tap the avatar on Today → Delete account).
```

> Keep the demo accounts and test payments on the **review build's** project only. On the live project, set `allow_mock_payments = false` and create a real test client you can share with Apple instead.
