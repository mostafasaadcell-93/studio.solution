-- Specialties: rules + search filter. Runs after all migrations (see run.sh).
do $$
declare
  k uuid := gen_random_uuid();
  n int;
  ok boolean;
begin
  -- 14 categories, every category has specialties
  select count(*) into n from public.categories;
  if n <> 14 then raise exception 'expected 14 categories, got %', n; end if;
  if exists (select 1 from public.categories c where not exists (select 1 from public.specialties s where s.category_id = c.id)) then
    raise exception 'a category has no specialties';
  end if;

  -- a creative offering Photo only
  insert into auth.users (id, email, raw_user_meta_data) values (k, 'spec@test.local', '{"role":"creative","full_name":"Spec Test"}');
  update public.creative_profiles set verification_status = 'approved', accepting_requests = true,
    service_governorate_ids = '{beirut}' where user_id = k;
  insert into public.creative_categories (creative_id, category_id) values (k, 'photographer');

  insert into public.creative_specialties (creative_id, specialty_id) values (k, 'photographer.food_photographer');

  -- specialty from a category they don't offer → refused
  begin
    insert into public.creative_specialties (creative_id, specialty_id) values (k, 'marketing.campaign_manager');
    raise exception 'other-category specialty was accepted';
  exception when others then
    if sqlerrm not like '%SPECIALTY_NOT_IN_CATEGORIES%' then raise; end if;
  end;

  -- max 10
  insert into public.creative_specialties (creative_id, specialty_id)
    select k, id from public.specialties where category_id = 'photographer' and id <> 'photographer.food_photographer' order by sort limit 9;
  begin
    insert into public.creative_specialties (creative_id, specialty_id) values (k, 'photographer.photo_retoucher');
    raise exception '11th specialty accepted';
  exception when others then
    if sqlerrm not like '%MAX_10_SPECIALTIES%' then raise; end if;
  end;

  -- search v2: filter by specialty, specialty names searchable, specialties returned
  select count(*) into n from public.search_creatives_v2(p_specialty => 'photographer.food_photographer', p_governorate => 'beirut');
  if n <> 1 then raise exception 'specialty filter found % (want 1)', n; end if;
  select count(*) into n from public.search_creatives_v2(p_specialty => 'videographer.wedding_videographer');
  if n <> 0 then raise exception 'wrong specialty matched'; end if;
  select count(*) into n from public.search_creatives_v2(p_query => 'Food Photo');
  if n <> 1 then raise exception 'text search by specialty found % (want 1)', n; end if;
  select 'photographer.food_photographer' = any(specialty_ids) into ok from public.search_creatives_v2(p_ids => array[k]);
  if not ok then raise exception 'specialty_ids not returned'; end if;
  -- old search still works
  select count(*) into n from public.search_creatives(p_ids => array[k]);
  if n <> 1 then raise exception 'old search broke'; end if;

  -- removing the category removes its specialties
  delete from public.creative_categories where creative_id = k and category_id = 'photographer';
  select count(*) into n from public.creative_specialties where creative_id = k;
  if n <> 0 then raise exception 'specialties left after category removed: %', n; end if;

  raise notice 'specialties: all checks passed';
  -- clean up
  delete from auth.users where id = k;
end $$;
