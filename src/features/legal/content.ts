// DRAFT legal text. Not legal advice — have a Lebanese lawyer/accountant review before launch.
type Doc = { title: string; sections: { h: string; p: string }[] };

export const LEGAL: Record<'terms' | 'privacy' | 'how-it-works' | 'delete-account', { en: Doc; ar: Doc }> = {
  terms: {
    en: {
      title: 'Terms of Service',
      sections: [
        { h: '1. What ClientTalentLink is', p: 'ClientTalentLink connects clients in Lebanon with independent creative professionals ("creatives"). Creatives are not our employees; each booking is an agreement between the client and the creative, facilitated by ClientTalentLink.' },
        { h: '2. Payments in the app', p: 'All payments for bookings happen inside the app through Whish. Clients pay a 30% deposit to confirm a booking and the remaining 70% no later than 3 days before the job date. ClientTalentLink holds these funds until the job is completed and then releases the creative\'s share.' },
        { h: '3. Platform fee', p: 'ClientTalentLink keeps a commission of 10% of the booking price (5% when the same client books the same creative again). The commission is deducted from the creative\'s share. Clients pay no extra fees.' },
        { h: '4. Completion and release', p: 'A job is completed when the client confirms it, or automatically 72 hours after the job ends or is delivered, unless the client opens a dispute in that time.' },
        { h: '5. Cancellations', p: 'Clients may cancel until 14 days before the job date for a refund minus a 5% fee. After that, the deposit goes to the creative (minus commission) and any balance paid is refunded. If the balance is not paid by its due date, the booking is cancelled under the same rule. If a creative cancels, the client receives a full refund and the creative receives a strike.' },
        { h: '6. Disputes', p: 'Clients can report a problem from the job date until the booking auto-confirms. ClientTalentLink reviews both sides and decides how the held money is split. Our decision on held funds is final within the app.' },
        { h: '7. Contact protection', p: 'Before the deposit is paid, sharing phone numbers, emails, social media handles or links is not allowed. Repeated attempts lead to strikes; three strikes suspend the account until reviewed. Arranging payment outside the app is not allowed and removes our payment protection.' },
        { h: '8. Accounts', p: 'You must give accurate information. Creatives must pass identity verification before appearing in search. We may suspend accounts that break these terms.' },
        { h: '9. Payouts and refunds', p: 'Creatives can withdraw available earnings (minimum $20) to their Whish number. Refunds are sent to the client\'s Whish account. Transfers are usually processed within 1–2 business days.' },
        { h: '10. Liability', p: 'ClientTalentLink is not responsible for the creative work itself beyond the payment protection described here. To the extent allowed by Lebanese law, our liability is limited to the fees we received for the booking concerned.' },
        { h: '11. Changes and contact', p: 'We may update these terms; we will notify you in the app. Questions: support@clienttalentlink.app (placeholder).' },
      ],
    },
    ar: {
      title: 'شروط الخدمة',
      sections: [
        { h: '١. ما هو ClientTalentLink', p: 'يصل ClientTalentLink العملاء في لبنان بمبدعين مستقلين. المبدعون ليسوا موظفين لدينا، وكل حجز هو اتفاق بين العميل والمبدع يتم عبر التطبيق.' },
        { h: '٢. الدفع داخل التطبيق', p: 'تتم جميع المدفوعات داخل التطبيق عبر Whish. يدفع العميل عربونًا بنسبة 30% لتأكيد الحجز، والـ70% المتبقية قبل 3 أيام على الأقل من موعد العمل. يحتفظ ClientTalentLink بالمبلغ حتى انتهاء العمل ثم يحوّل حصة المبدع.' },
        { h: '٣. عمولة المنصة', p: 'يحتفظ ClientTalentLink بعمولة 10% من سعر الحجز (5% عند تكرار الحجز بين العميل والمبدع نفسيهما)، وتُخصم من حصة المبدع. لا يدفع العميل أي رسوم إضافية.' },
        { h: '٤. إنهاء العمل وتحويل المبلغ', p: 'يُعتبر العمل منجزًا عند تأكيد العميل، أو تلقائيًا بعد 72 ساعة من انتهاء العمل أو تسليمه ما لم يفتح العميل نزاعًا.' },
        { h: '٥. الإلغاء', p: 'يمكن للعميل الإلغاء حتى 14 يومًا قبل الموعد مع استرداد المبلغ ناقص رسوم 5%. بعد ذلك يذهب العربون إلى المبدع (ناقص العمولة) ويُستردّ أي رصيد مدفوع. إذا ألغى المبدع، يسترد العميل كامل المبلغ ويحصل المبدع على إنذار.' },
        { h: '٦. النزاعات', p: 'يمكن للعميل الإبلاغ عن مشكلة من يوم العمل حتى التأكيد التلقائي. يراجع ClientTalentLink الطرفين ويقرر كيفية توزيع المبلغ المحجوز.' },
        { h: '٧. حماية التواصل', p: 'قبل دفع العربون، يُمنع تبادل أرقام الهاتف أو البريد الإلكتروني أو حسابات التواصل الاجتماعي أو الروابط. تكرار المحاولة يؤدي إلى إنذارات، وثلاثة إنذارات توقف الحساب حتى المراجعة.' },
        { h: '٨. الحسابات', p: 'يجب تقديم معلومات صحيحة. لا يظهر المبدع في البحث قبل التحقق من هويته.' },
        { h: '٩. السحب والاسترداد', p: 'يمكن للمبدع سحب أرباحه المتاحة (حد أدنى 20$) إلى رقم Whish. تُرسل المبالغ المستردة إلى حساب Whish الخاص بالعميل.' },
        { h: '١٠. المسؤولية', p: 'لا يتحمل ClientTalentLink مسؤولية العمل الإبداعي بحد ذاته خارج حماية الدفع الموضحة هنا، ضمن حدود القانون اللبناني.' },
        { h: '١١. التعديلات والتواصل', p: 'قد نحدّث هذه الشروط وسنعلمك داخل التطبيق. للأسئلة: support@clienttalentlink.app (مؤقت).' },
      ],
    },
  },
  privacy: {
    en: {
      title: 'Privacy Policy',
      sections: [
        { h: 'What we collect', p: 'Your name, email, phone number, area, profile photo, and for creatives: portfolio, packages, Whish number and identity documents. We also keep your requests, bookings, payments, messages and reviews.' },
        { h: 'Why', p: 'To run bookings and payments, protect both sides, verify creatives, prevent fraud and contact-sharing before deposit, and send you notifications.' },
        { h: 'Who sees what', p: 'Your phone number is shown only to the other party of a booking after the deposit is paid. Identity documents are visible only to our verification team. Reviews and creative profiles are public in the app.' },
        { h: 'Payments', p: 'Payments are processed by Whish. We do not store card details.' },
        { h: 'Location', p: 'If you allow it, we use your phone\'s location once to suggest your nearest city. We save only the city you pick, never your exact location, and we don\'t track you.' },
        { h: 'Notifications', p: 'If you allow notifications, we store a device token to send you booking updates. You can turn them off in your phone settings.' },
        { h: 'Storage and security', p: 'Data is stored with our hosting provider (Supabase) on servers in the European Union (Frankfurt). Access is restricted by row-level security rules, and identity documents are kept in a private storage area.' },
        { h: 'Your rights', p: 'You can edit your profile and delete your account in the app. Some records (bookings, payments) are kept as required for accounting and disputes.' },
        { h: 'Contact', p: 'privacy@clienttalentlink.app (placeholder).' },
      ],
    },
    ar: {
      title: 'سياسة الخصوصية',
      sections: [
        { h: 'ما الذي نجمعه', p: 'اسمك، بريدك الإلكتروني، رقم هاتفك، منطقتك، صورتك، وللمبدعين: الأعمال والباقات ورقم Whish ووثائق الهوية. ونحتفظ بالطلبات والحجوزات والمدفوعات والرسائل والتقييمات.' },
        { h: 'لماذا', p: 'لإدارة الحجوزات والمدفوعات، حماية الطرفين، التحقق من المبدعين، ومنع الاحتيال ومشاركة معلومات التواصل قبل العربون.' },
        { h: 'من يرى ماذا', p: 'لا يظهر رقم هاتفك إلا للطرف الآخر في الحجز بعد دفع العربون. وثائق الهوية لا يراها إلا فريق التحقق.' },
        { h: 'المدفوعات', p: 'تتم معالجة المدفوعات عبر Whish، ولا نخزّن بيانات البطاقات.' },
        { h: 'الموقع', p: 'إذا سمحت بذلك، نستخدم موقع هاتفك مرة واحدة لاقتراح أقرب مدينة إليك. نحفظ المدينة التي تختارها فقط، لا موقعك الدقيق، ولا نتتبّعك.' },
        { h: 'الإشعارات', p: 'إذا سمحت بالإشعارات، نحفظ رمز جهازك لإرسال تحديثات الحجز. يمكنك إيقافها من إعدادات هاتفك.' },
        { h: 'التخزين والأمان', p: 'تُخزّن البيانات لدى مزوّد الاستضافة (Supabase) على خوادم في الاتحاد الأوروبي (فرانكفورت)، مع قواعد وصول صارمة، وتُحفظ وثائق الهوية في مساحة تخزين خاصة.' },
        { h: 'حقوقك', p: 'يمكنك تعديل ملفك وحذف حسابك من التطبيق. نحتفظ ببعض السجلات (الحجوزات والمدفوعات) لأغراض المحاسبة والنزاعات.' },
        { h: 'التواصل', p: 'privacy@clienttalentlink.app (مؤقت).' },
      ],
    },
  },
  'how-it-works': {
    en: {
      title: 'How payments work',
      sections: [
        { h: '1. Ask for free', p: 'Send a request with your date and needs. Asking is free and you only pay if you accept a quote.' },
        { h: '2. Pay a 30% deposit', p: 'Accepting a quote and paying the deposit in the app confirms your date. Phone numbers and chat unlock at that moment.' },
        { h: '3. Pay the balance in the app', p: 'The remaining 70% is due 3 days before the job. We remind you 7 days, 2 days and on the due date.' },
        { h: '4. We hold your money', p: 'The creative gets paid only after you confirm the job is done, or 72 hours after it, unless you report a problem.' },
        { h: 'If something goes wrong', p: 'If the creative cancels or does not show, you get your money back. Disputes are reviewed by our team.' },
      ],
    },
    ar: {
      title: 'كيف يعمل الدفع',
      sections: [
        { h: '١. اطلب مجانًا', p: 'أرسل طلبًا بموعدك واحتياجاتك. الطلب مجاني، ولا تدفع إلا إذا قبلت عرضًا.' },
        { h: '٢. ادفع عربون 30%', p: 'قبول العرض ودفع العربون داخل التطبيق يثبّت موعدك، ويُفتح الهاتف والدردشة فورًا.' },
        { h: '٣. ادفع الرصيد داخل التطبيق', p: 'الـ70% المتبقية مستحقة قبل 3 أيام من العمل، ونذكّرك قبل 7 أيام ويومين ويوم الاستحقاق.' },
        { h: '٤. نحتفظ بأموالك', p: 'لا يحصل المبدع على المبلغ إلا بعد تأكيدك انتهاء العمل، أو بعد 72 ساعة منه ما لم تبلّغ عن مشكلة.' },
        { h: 'إذا حدث خطأ', p: 'إذا ألغى المبدع أو لم يحضر، تسترد أموالك. يراجع فريقنا النزاعات.' },
      ],
    },
  },
  'delete-account': {
    en: {
      title: 'Delete your account',
      sections: [
        { h: 'In the app', p: 'Clients: Profile → Delete account. Creatives: Edit profile → Delete account. Confirm, and your account is closed right away: you are signed out and can no longer sign in with it.' },
        { h: 'Without the app', p: 'Email support@clienttalentlink.app (placeholder) from the email address of your account with the subject "Delete my account". We delete it within 7 days and confirm by email.' },
        { h: 'What is deleted', p: 'Your name, profile photo, phone numbers, Whish number, portfolio, packages, saved creatives and notification tokens. Open requests and quotes are cancelled. Your email is released, so you can sign up again later as a new account.' },
        { h: 'What we keep, and for how long', p: 'Records of past bookings, payments, refunds and reviews are kept without your name for up to 7 years, because Lebanese law requires financial records and because the other person in a booking still needs their history. Reports and disputes are kept as long as needed to resolve them.' },
        { h: 'When deletion has to wait', p: 'If you have an active booking, or money still owed to you or by you (an unpaid payout or refund), finish or cancel it first. The app tells you what is blocking.' },
      ],
    },
    ar: {
      title: 'حذف حسابك',
      sections: [
        { h: 'من داخل التطبيق', p: 'العملاء: الملف الشخصي ← حذف الحساب. المبدعون: تعديل الملف ← حذف الحساب. بعد التأكيد يُغلق حسابك فورًا: يتم تسجيل خروجك ولا يمكنك الدخول به بعد ذلك.' },
        { h: 'من دون التطبيق', p: 'راسلنا على support@clienttalentlink.app (مؤقت) من بريد حسابك بعنوان "احذف حسابي". نحذفه خلال 7 أيام ونؤكّد لك بالبريد.' },
        { h: 'ما يُحذف', p: 'اسمك وصورتك وأرقام هاتفك ورقم Whish وأعمالك وباقاتك والمبدعون المحفوظون ورموز الإشعارات. تُلغى الطلبات والعروض المفتوحة. ويُحرَّر بريدك فيمكنك التسجيل لاحقًا بحساب جديد.' },
        { h: 'ما نحتفظ به ولأي مدة', p: 'نحتفظ بسجلات الحجوزات والمدفوعات والمبالغ المستردة والتقييمات السابقة من دون اسمك لمدة تصل إلى 7 سنوات، لأن القانون اللبناني يفرض حفظ السجلات المالية، ولأن الطرف الآخر في الحجز ما زال يحتاج إلى سجله. تُحفظ البلاغات والنزاعات طالما يلزم لحلّها.' },
        { h: 'متى يتأخر الحذف', p: 'إذا كان لديك حجز نشط أو مبلغ مستحق لك أو عليك (دفعة أو استرداد لم يُنفّذ)، أنهِه أو ألغِه أولًا. سيخبرك التطبيق بما يمنع الحذف.' },
      ],
    },
  },
};
