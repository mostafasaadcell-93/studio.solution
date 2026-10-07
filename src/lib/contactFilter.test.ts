import { describe, expect, it } from 'vitest';

import { containsContactInfo } from './contactFilter';

// Same cases as supabase/tests/contact_filter.test.sql
const mustBlock = [
  'call me 71 234 567', '70-123-456', '+961 3 123456', '00961 71 123 456', '٧١٢٣٤٥٦٧',
  'seven one two three four five six', 'sab3a wa7ad tnen tleti arb3a', '7 one 2 three 4 five 6',
  'my insta is @studio.karim', 'find me on instagram', 'whatsapp me', 'wtsp', 'karim at gmail dot com',
  'karim@gmail.com', 'www.karimphoto.com', 'wa.me/96171234567', 'رقمي ٧١٢٣٤٥٦٧', 'راسلني على واتساب',
];
const mustAllow = [
  '8 hours of coverage', '600+ edited photos', 'Delivery in 3 weeks', '2 photographers and a drone',
  'Full day package $1,500', 'Wedding on 14/11/2026', 'Available 2024-2026 season', '4K drone footage',
  '10 years of experience', 'Album of 30 pages', 'Golden-hour session at the old port',
  'Wedding on 2026-11-14 in Batroun', 'Rating 4.9 from 126 reviews', 'Includes a second shooter',
];

describe('containsContactInfo', () => {
  it.each(mustBlock)('blocks %s', (s) => expect(containsContactInfo(s)).not.toBeNull());
  it.each(mustAllow)('allows %s', (s) => expect(containsContactInfo(s)).toBeNull());
});
