-- Contact protection (PRODUCT_SPEC §8). The SAME rules live in src/lib/contactFilter.ts.
-- If you change one, change the other and run both test suites.

create table public.moderation_flags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source text not null,
  excerpt text not null,
  rule text not null,
  action text not null check (action in ('warned', 'strike')),
  removed boolean not null default false, -- strike removed by an admin
  created_at timestamptz not null default now(),
  reviewed_by uuid,
  reviewed_at timestamptz
);
create index on public.moderation_flags (user_id, created_at desc);
alter table public.moderation_flags enable row level security;
create policy "flags readable by owner/admin" on public.moderation_flags for select
  using (user_id = auth.uid() or public.is_admin());

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (reason in ('contact_in_photos', 'fake_profile', 'inappropriate', 'other')),
  details text not null default '' check (char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
create policy "reports readable by reporter/admin" on public.reports for select
  using (reporter_id = auth.uid() or public.is_admin());
create policy "reports insert by signed in" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and target_user_id <> auth.uid());

-- ---------- detection ----------

create or replace function public.contact_normalize(p text) returns text
language sql immutable as $$
  select translate(
    regexp_replace(
      translate(lower(coalesce(p, '')), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'),
      '[ً-ْـ]', '', 'g'),
    'أإآة', 'اااه')
$$;

create or replace function public.contains_contact_info(p_text text) returns text
language plpgsql immutable as $$
declare
  t text;
  words text[];
  joined text;
  tok text;
  w text;
  run_digits int := 0;
  run_words int := 0;
  num_words constant text[] := array[
    -- English
    'zero','oh','one','two','three','four','five','six','seven','eight','nine',
    -- Arabizi
    'sifr','wa7ad','wahad','wahed','wa7ed','tnen','itnen','tnein','tleti','tlete','tlate','tleteh',
    'arb3a','arba3a','arb3','arba','khamse','5amse','khamsa','sitte','sette','sab3a','sabaa','saba3',
    'tmene','tamene','tmeneh','tis3a','tes3a','tisaa',
    -- Arabic (after normalisation: ة→ه, أ→ا)
    'صفر','واحد','اثنين','اتنين','اثنان','ثلاثه','تلاته','ثلاث','تلات','اربعه','اربع','خمسه','خمس',
    'سته','ست','سبعه','سبع','ثمانيه','تمانيه','ثمان','تمن','تسعه','تسع'];
  social constant text[] := array[
    'instagram','insta','ig','whatsapp','whatsap','watsap','watsapp','wtsp','wts','telegram','snapchat',
    'tiktok','facebook','fb','messenger','viber','gmail','hotmail','yahoo','outlook','icloud',
    'واتساب','واتس','وتساب','انستغرام','انستقرام','انستا','تلغرام','تيليغرام','فيسبوك','فايسبوك','سناب','سناب شات','تيك توك','فايبر'];
  phrases constant text[] := array[
    'call me','text me','dm me','message me','contact me','reach me','my number','my phone','phone number',
    'whats app','ring me','رقمي','اتصل','اتصلي','اتصلوا','كلمني','راسلني','تواصل معي'];
begin
  if p_text is null or btrim(p_text) = '' then return null; end if;
  t := public.contact_normalize(p_text);

  -- emails, links, handles
  if t ~ '[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}' then return 'email'; end if;
  if t ~ '[a-z0-9._-]+\s+(at|\(at\)|\[at\])\s+[a-z0-9-]+\s+(dot|\(dot\)|\[dot\])\s+[a-z]{2,}' then return 'email'; end if;
  if t ~ '(https?://|www\.)' then return 'link'; end if;
  if t ~ '(wa\.me|t\.me|bit\.ly|linktr\.ee)' then return 'link'; end if;
  if t ~ '[a-z0-9-]+\.(com|net|org|lb|me|io|co|info|biz|app|link|ly|ee|tv|gg|site|online|store)([^a-z0-9]|$)' then return 'link'; end if;
  if t ~ '(^|[\s(])@[a-z0-9_.]{2,}' then return 'handle'; end if;

  -- whole-word social apps and phrases
  words := array_remove(regexp_split_to_array(t, '[^a-z0-9ء-ي]+'), '');
  joined := ' ' || array_to_string(words, ' ') || ' ';
  foreach w in array social loop
    if position(' ' || w || ' ' in joined) > 0 then return 'social'; end if;
  end loop;
  foreach w in array phrases loop
    if position(' ' || w || ' ' in joined) > 0 then return 'phrase'; end if;
  end loop;

  -- numbers: drop dates and year ranges first, then look for digit runs
  t := regexp_replace(t, '(^|[^0-9])[0-9]{1,2}[/.-][0-9]{1,2}[/.-](19|20)[0-9]{2}([^0-9]|$)', '\1 \3', 'g');
  t := regexp_replace(t, '(^|[^0-9])(19|20)[0-9]{2}[/.-][0-9]{1,2}[/.-][0-9]{1,2}([^0-9]|$)', '\1 \3', 'g');
  t := regexp_replace(t, '(^|[^0-9])(19|20)[0-9]{2}\s*[-–/]\s*(19|20)[0-9]{2}([^0-9]|$)', '\1 \4', 'g');

  -- spaces, dots, dashes and brackets are "joiners" between digits; anything else breaks a run
  foreach tok in array regexp_split_to_array(t, '[\s.()\[\]-]+') loop
    tok := btrim(tok, ',;:!?''"');
    tok := regexp_replace(tok, '^\+', '');
    if tok = '' then continue; end if;
    if tok ~ '^[0-9]+$' then
      run_digits := run_digits + length(tok);
    elsif tok = any(num_words) then
      run_digits := run_digits + 1;
      run_words := run_words + 1;
    else
      if run_digits >= 7 then return 'phone'; end if;
      if run_words >= 1 and run_digits >= 5 then return 'number_words'; end if;
      run_digits := 0; run_words := 0;
    end if;
  end loop;
  if run_digits >= 7 then return 'phone'; end if;
  if run_words >= 1 and run_digits >= 5 then return 'number_words'; end if;
  return null;
end $$;

-- App pre-check (no side effects).
create or replace function public.check_contact_info(p_text text) returns text
language sql stable security definer set search_path = public as $$
  select public.contains_contact_info(p_text)
$$;

-- ---------- violations ----------

create or replace function public.record_contact_violation(p_user uuid, p_source text, p_excerpt text, p_rule text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_recent int;
  v_action text;
  v_strikes int;
begin
  if p_user is null then return null; end if;
  select count(*) into v_recent from public.moderation_flags
   where user_id = p_user and created_at > now() - interval '90 days' and not removed;
  v_action := case when v_recent = 0 then 'warned' else 'strike' end;
  insert into public.moderation_flags (user_id, source, excerpt, rule, action)
  values (p_user, p_source, left(coalesce(p_excerpt, ''), 300), p_rule, v_action);

  if v_action = 'warned' then
    perform public.notify(p_user, 'contact_warning');
  else
    update public.profiles set strikes = strikes + 1 where id = p_user returning strikes into v_strikes;
    perform public.notify(p_user, 'strike_added', jsonb_build_object('strikes', v_strikes));
    perform public.apply_strike_suspension(p_user);
  end if;
  return v_action;
end $$;

-- Suspends a user once strikes reach the threshold.
create or replace function public.apply_strike_suspension(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_strikes int;
begin
  select strikes into v_strikes from public.profiles where id = p_user;
  if v_strikes >= public.setting_num('strikes_to_suspend') then
    update public.profiles set status = 'suspended' where id = p_user and status = 'active';
    if found then
      perform public.notify(p_user, 'account_suspended');
      perform public.notify_admins('admin_user_suspended', jsonb_build_object('user_id', p_user));
    end if;
  end if;
end $$;

-- Generic trigger: TG_ARGV[0] = column holding the author's user id, the rest = text / text[] columns.
-- Never raises (that would roll back the flag): blanks new text on insert, keeps the old value on update.
create or replace function public.enforce_contact_filter() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_new jsonb := to_jsonb(new);
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  v_user uuid := (v_new ->> tg_argv[0])::uuid;
  v_col text;
  v_val jsonb;
  v_rule text;
  v_item text;
  v_kept jsonb;
  v_hit_rule text;
  v_hit_text text;
  i int;
begin
  for i in 1 .. tg_nargs - 1 loop
    v_col := tg_argv[i];
    v_val := v_new -> v_col;
    if v_val is null or v_val = 'null'::jsonb then continue; end if;
    if tg_op = 'UPDATE' and v_val = (v_old -> v_col) then continue; end if;

    if jsonb_typeof(v_val) = 'string' then
      v_rule := public.contains_contact_info(v_val #>> '{}');
      if v_rule is not null then
        new := jsonb_populate_record(new, jsonb_build_object(v_col,
          case when tg_op = 'INSERT' then to_jsonb(''::text) else v_old -> v_col end));
        v_hit_rule := v_rule; v_hit_text := v_val #>> '{}';
      end if;
    elsif jsonb_typeof(v_val) = 'array' then
      v_kept := '[]'::jsonb;
      v_rule := null;
      for v_item in select jsonb_array_elements_text(v_val) loop
        if public.contains_contact_info(v_item) is null then
          v_kept := v_kept || to_jsonb(v_item);
        else
          v_rule := public.contains_contact_info(v_item); v_hit_text := v_item;
        end if;
      end loop;
      if v_rule is not null then
        new := jsonb_populate_record(new, jsonb_build_object(v_col,
          case when tg_op = 'INSERT' then v_kept else v_old -> v_col end));
        v_hit_rule := v_rule;
      end if;
    end if;
  end loop;

  if v_hit_rule is not null then
    perform public.record_contact_violation(v_user, tg_table_name, v_hit_text, v_hit_rule);
  end if;
  return new;
end $$;

create trigger contact_filter before insert or update on public.creative_profiles
  for each row execute function public.enforce_contact_filter('user_id', 'headline', 'bio');
create trigger contact_filter before insert or update on public.packages
  for each row execute function public.enforce_contact_filter('creative_id', 'title', 'description', 'deliverables');
create trigger contact_filter before insert or update on public.portfolio_items
  for each row execute function public.enforce_contact_filter('creative_id', 'caption');
create trigger contact_filter before insert or update on public.profiles
  for each row execute function public.enforce_contact_filter('id', 'full_name');

revoke all on function public.record_contact_violation(uuid, text, text, text), public.apply_strike_suspension(uuid)
  from public, anon, authenticated;
revoke all on function public.check_contact_info(text) from public, anon;
grant execute on function public.check_contact_info(text) to authenticated;
