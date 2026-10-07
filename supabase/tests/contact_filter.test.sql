-- Contact filter cases (same list as src/lib/contactFilter.test.ts).
-- Run: psql -v ON_ERROR_STOP=1 -f supabase/tests/contact_filter.test.sql
do $$
declare
  must_block text[] := array[
    'call me 71 234 567', '70-123-456', '+961 3 123456', '00961 71 123 456', '٧١٢٣٤٥٦٧',
    'seven one two three four five six', 'sab3a wa7ad tnen tleti arb3a', '7 one 2 three 4 five 6',
    'my insta is @studio.karim', 'find me on instagram', 'whatsapp me', 'wtsp', 'karim at gmail dot com',
    'karim@gmail.com', 'www.karimphoto.com', 'wa.me/96171234567', 'رقمي ٧١٢٣٤٥٦٧', 'راسلني على واتساب'];
  must_allow text[] := array[
    '8 hours of coverage', '600+ edited photos', 'Delivery in 3 weeks', '2 photographers and a drone',
    'Full day package $1,500', 'Wedding on 14/11/2026', 'Available 2024-2026 season', '4K drone footage',
    '10 years of experience', 'Album of 30 pages', 'Golden-hour session at the old port',
    'Wedding on 2026-11-14 in Batroun', 'Rating 4.9 from 126 reviews', 'Includes a second shooter'];
  s text;
  fails int := 0;
begin
  foreach s in array must_block loop
    if public.contains_contact_info(s) is null then
      raise warning 'SHOULD BLOCK: %', s; fails := fails + 1;
    end if;
  end loop;
  foreach s in array must_allow loop
    if public.contains_contact_info(s) is not null then
      raise warning 'SHOULD ALLOW: % (rule %)', s, public.contains_contact_info(s); fails := fails + 1;
    end if;
  end loop;
  if fails > 0 then raise exception 'contact filter: % failures', fails; end if;
  raise notice 'contact filter: % block + % allow cases passed', array_length(must_block, 1), array_length(must_allow, 1);
end $$;
