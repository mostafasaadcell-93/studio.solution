// Mirror of public.contains_contact_info() in
// supabase/migrations/20261007000500_contact_filter.sql. The database is the
// real gate; this gives instant feedback while typing. Keep both in sync.

export type ContactRule = 'email' | 'link' | 'handle' | 'social' | 'phrase' | 'phone' | 'number_words';

const NUM_WORDS = new Set([
  'zero', 'oh', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'sifr', 'wa7ad', 'wahad', 'wahed', 'wa7ed', 'tnen', 'itnen', 'tnein', 'tleti', 'tlete', 'tlate', 'tleteh',
  'arb3a', 'arba3a', 'arb3', 'arba', 'khamse', '5amse', 'khamsa', 'sitte', 'sette', 'sab3a', 'sabaa', 'saba3',
  'tmene', 'tamene', 'tmeneh', 'tis3a', 'tes3a', 'tisaa',
  'صفر', 'واحد', 'اثنين', 'اتنين', 'اثنان', 'ثلاثه', 'تلاته', 'ثلاث', 'تلات', 'اربعه', 'اربع', 'خمسه', 'خمس',
  'سته', 'ست', 'سبعه', 'سبع', 'ثمانيه', 'تمانيه', 'ثمان', 'تمن', 'تسعه', 'تسع',
]);

const SOCIAL = [
  'instagram', 'insta', 'ig', 'whatsapp', 'whatsap', 'watsap', 'watsapp', 'wtsp', 'wts', 'telegram', 'snapchat',
  'tiktok', 'facebook', 'fb', 'messenger', 'viber', 'gmail', 'hotmail', 'yahoo', 'outlook', 'icloud',
  'واتساب', 'واتس', 'وتساب', 'انستغرام', 'انستقرام', 'انستا', 'تلغرام', 'تيليغرام', 'فيسبوك', 'فايسبوك', 'سناب', 'سناب شات', 'تيك توك', 'فايبر',
];

const PHRASES = [
  'call me', 'text me', 'dm me', 'message me', 'contact me', 'reach me', 'my number', 'my phone', 'phone number',
  'whats app', 'ring me', 'رقمي', 'اتصل', 'اتصلي', 'اتصلوا', 'كلمني', 'راسلني', 'تواصل معي',
];

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';

export function contactNormalize(p: string): string {
  let t = p.toLowerCase();
  t = t.replace(/[٠-٩۰-۹]/g, (d) => String(ARABIC_DIGITS.indexOf(d) % 10));
  t = t.replace(/[ً-ْـ]/g, '');
  return t.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
}

export function containsContactInfo(text: string | null | undefined): ContactRule | null {
  if (!text || !text.trim()) return null;
  let t = contactNormalize(text);

  if (/[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/.test(t)) return 'email';
  if (/[a-z0-9._-]+\s+(at|\(at\)|\[at\])\s+[a-z0-9-]+\s+(dot|\(dot\)|\[dot\])\s+[a-z]{2,}/.test(t)) return 'email';
  if (/(https?:\/\/|www\.)/.test(t)) return 'link';
  if (/(wa\.me|t\.me|bit\.ly|linktr\.ee)/.test(t)) return 'link';
  if (/[a-z0-9-]+\.(com|net|org|lb|me|io|co|info|biz|app|link|ly|ee|tv|gg|site|online|store)([^a-z0-9]|$)/.test(t)) return 'link';
  if (/(^|[\s(])@[a-z0-9_.]{2,}/.test(t)) return 'handle';

  const words = t.split(/[^a-z0-9ء-ي]+/).filter(Boolean);
  const joined = ` ${words.join(' ')} `;
  if (SOCIAL.some((w) => joined.includes(` ${w} `))) return 'social';
  if (PHRASES.some((w) => joined.includes(` ${w} `))) return 'phrase';

  t = t.replace(/(^|[^0-9])[0-9]{1,2}[/.-][0-9]{1,2}[/.-](19|20)[0-9]{2}(?=[^0-9]|$)/g, '$1 ');
  t = t.replace(/(^|[^0-9])(19|20)[0-9]{2}[/.-][0-9]{1,2}[/.-][0-9]{1,2}(?=[^0-9]|$)/g, '$1 ');
  t = t.replace(/(^|[^0-9])(19|20)[0-9]{2}\s*[-–/]\s*(19|20)[0-9]{2}(?=[^0-9]|$)/g, '$1 ');

  let runDigits = 0;
  let runWords = 0;
  const check = (): ContactRule | null => {
    if (runDigits >= 7) return 'phone';
    if (runWords >= 1 && runDigits >= 5) return 'number_words';
    return null;
  };
  for (let tok of t.split(/[\s.()[\]-]+/)) {
    tok = tok.replace(/^[,;:!?'"]+|[,;:!?'"]+$/g, '').replace(/^\+/, '');
    if (!tok) continue;
    if (/^[0-9]+$/.test(tok)) {
      runDigits += tok.length;
    } else if (NUM_WORDS.has(tok)) {
      runDigits += 1;
      runWords += 1;
    } else {
      const hit = check();
      if (hit) return hit;
      runDigits = 0;
      runWords = 0;
    }
  }
  return check();
}
