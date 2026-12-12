-- Specialties: a second level under each category (e.g. Photo → Food Photographer).
-- Creatives pick up to 10 specialties from the categories they offer; clients filter by them.
-- Safe to run more than once (also pasted by hand in the SQL editor, see SETUP.md).

create table if not exists public.specialties (
  id text primary key,
  category_id text not null references public.categories(id) on delete cascade,
  name_en text not null,
  name_ar text not null,
  sort int not null default 0
);
create index if not exists specialties_category_idx on public.specialties (category_id, sort);
alter table public.specialties enable row level security;
drop policy if exists "reference is public" on public.specialties;
create policy "reference is public" on public.specialties for select using (true);

create table if not exists public.creative_specialties (
  creative_id uuid not null references public.creative_profiles(user_id) on delete cascade,
  specialty_id text not null references public.specialties(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (creative_id, specialty_id)
);
create index if not exists creative_specialties_specialty_idx on public.creative_specialties (specialty_id);

-- A specialty must belong to one of the creative's categories; at most 10.
create or replace function public.check_creative_specialty() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.specialties s
    join public.creative_categories cc on cc.category_id = s.category_id and cc.creative_id = new.creative_id
    where s.id = new.specialty_id
  ) then
    perform public.fail('SPECIALTY_NOT_IN_CATEGORIES');
  end if;
  if (select count(*) from public.creative_specialties where creative_id = new.creative_id) >= 10 then
    perform public.fail('MAX_10_SPECIALTIES');
  end if;
  return new;
end $$;
revoke all on function public.check_creative_specialty() from public, anon, authenticated;
drop trigger if exists creative_specialties_check on public.creative_specialties;
create trigger creative_specialties_check before insert on public.creative_specialties
  for each row execute function public.check_creative_specialty();

-- Removing a category removes its specialties from that creative.
create or replace function public.drop_specialties_of_category() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.creative_specialties cs
  using public.specialties s
  where cs.creative_id = old.creative_id and cs.specialty_id = s.id and s.category_id = old.category_id;
  return old;
end $$;
revoke all on function public.drop_specialties_of_category() from public, anon, authenticated;
drop trigger if exists creative_categories_drop_specialties on public.creative_categories;
create trigger creative_categories_drop_specialties after delete on public.creative_categories
  for each row execute function public.drop_specialties_of_category();

alter table public.creative_specialties enable row level security;
drop policy if exists "specialties of creative readable" on public.creative_specialties;
create policy "specialties of creative readable" on public.creative_specialties for select
  using (creative_id = auth.uid() or public.is_admin() or public.is_visible_creative(creative_id));
drop policy if exists "specialties by owner" on public.creative_specialties;
create policy "specialties by owner" on public.creative_specialties for insert with check (creative_id = auth.uid());
drop policy if exists "specialties delete by owner" on public.creative_specialties;
create policy "specialties delete by owner" on public.creative_specialties for delete using (creative_id = auth.uid());

-- Search v2 = search_creatives + specialty filter + specialty names in text search, and returns
-- each creative's specialties. The old function stays for app versions that don't know v2.
create or replace function public.search_creatives_v2(
  p_category text default null, p_governorate text default null, p_date date default null,
  p_min_price numeric default null, p_max_price numeric default null, p_min_rating numeric default null,
  p_include_travel boolean default true, p_query text default null, p_sort text default 'top_rated',
  p_limit int default 20, p_offset int default 0, p_ids uuid[] default null, p_specialty text default null
) returns table (
  id uuid, full_name text, avatar_path text, headline text, category_id text, category_ids text[],
  base_city_id text, travels boolean, rating_avg numeric, rating_count int, jobs_done int,
  median_reply_minutes int, starting_price_usd numeric, photos text[], created_at timestamptz,
  serves_area boolean, total_count bigint, specialty_ids text[]
) language sql stable security definer set search_path = public as $$
  with base as (
    select c.*, p.full_name, p.avatar_path,
      (select array_agg(cc.category_id order by cc.sort, cc.category_id) from public.creative_categories cc where cc.creative_id = c.user_id) as cats,
      (select array_agg(cs.specialty_id order by s.sort) from public.creative_specialties cs
         join public.specialties s on s.id = cs.specialty_id where cs.creative_id = c.user_id) as specs,
      (select array_agg(pi.storage_path order by pi.sort, pi.created_at) from (
          select storage_path, sort, created_at from public.portfolio_items where creative_id = c.user_id order by sort, created_at limit 3) pi) as pics,
      (c.rating_avg * c.rating_count + 4.5 * 5) / (c.rating_count + 5) as bayes,
      (p_governorate is null or p_governorate = any(c.service_governorate_ids)) as serves
    from public.creative_profiles c join public.profiles p on p.id = c.user_id
    where c.verification_status = 'approved' and c.accepting_requests and p.status = 'active'
      and (p_ids is null or c.user_id = any(p_ids))
  )
  select b.user_id, b.full_name, b.avatar_path, b.headline,
    coalesce(case when p_category = any(b.cats) then p_category end, b.cats[1]), b.cats,
    b.base_city_id, b.travels, b.rating_avg, b.rating_count, b.jobs_done, b.median_reply_minutes,
    b.starting_price_usd, coalesce(b.pics, '{}'), b.created_at, b.serves, count(*) over (),
    coalesce(b.specs, '{}')
  from base b
  where (p_category is null or p_category = any(b.cats))
    and (p_specialty is null or p_specialty = any(b.specs))
    and (b.serves or (coalesce(p_include_travel, true) and b.travels))
    and (p_date is null or not b.one_job_per_day or not exists (
         select 1 from public.availability_blocks a where a.creative_id = b.user_id and a.date = p_date))
    and (p_min_price is null or b.starting_price_usd >= p_min_price)
    and (p_max_price is null or b.starting_price_usd <= p_max_price)
    and (p_min_rating is null or b.rating_avg >= p_min_rating)
    and (p_query is null or trim(p_query) = '' or b.full_name ilike '%' || trim(p_query) || '%'
         or b.headline ilike '%' || trim(p_query) || '%'
         or exists (select 1 from public.categories cat where cat.id = any(b.cats)
                    and (cat.name_en ilike '%' || trim(p_query) || '%' or cat.name_ar ilike '%' || trim(p_query) || '%'))
         or exists (select 1 from public.specialties sp where sp.id = any(b.specs)
                    and (sp.name_en ilike '%' || trim(p_query) || '%' or sp.name_ar ilike '%' || trim(p_query) || '%')))
  order by
    case when p_sort = 'price_asc' then b.starting_price_usd end asc nulls last,
    case when p_sort = 'price_desc' then b.starting_price_usd end desc nulls last,
    case when p_sort = 'fastest_reply' then b.median_reply_minutes end asc nulls last,
    case when p_sort = 'newest' then b.verified_at end desc nulls last,
    b.serves desc, b.bayes desc, b.rating_count desc, b.user_id
  limit least(coalesce(p_limit, 20), 50) offset coalesce(p_offset, 0)
$$;
revoke all on function public.search_creatives_v2(text, text, date, numeric, numeric, numeric, boolean, text, text, int, int, uuid[], text) from public, anon;
grant execute on function public.search_creatives_v2(text, text, date, numeric, numeric, numeric, boolean, text, text, int, int, uuid[], text) to authenticated;
