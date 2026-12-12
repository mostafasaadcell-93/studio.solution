-- Creative Hub: specialties (Dec 2026)
-- Paste this whole file into Supabase -> SQL Editor -> New query -> Run.
-- Safe to run more than once. Adds the 6 new categories, ~230 specialties (EN/AR),
-- gives the demo creatives a few specialties, and marks both migrations as applied
-- so a later `npx supabase db push` won't run them again.

begin;

-- ===== 20261212000100_specialties.sql =====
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


-- ===== 20261212000200_specialties_data.sql =====
-- GENERATED by scripts/build-reference-migration.mjs from data/specialties.json. Do not edit by hand.
-- New categories + their preset questions + all specialties. Safe to run more than once.
insert into public.categories (id, name_en, short_en, name_ar, short_ar, icon, work_mode, sort) values
  ('photographer', 'Photographers', 'Photo', 'مصورون فوتوغرافيون', 'تصوير', 'camera', 'on_site', '1'),
  ('videographer', 'Videographers', 'Video', 'مصورو فيديو', 'فيديو', 'video', 'on_site', '2'),
  ('editor', 'Editors', 'Editing', 'محرّرو فيديو وصور', 'مونتاج', 'scissors', 'remote', '3'),
  ('designer', 'Designers', 'Design', 'مصممون', 'تصميم', 'pen-tool', 'remote', '4'),
  ('filmmaker', 'Filmmakers & directors', 'Film', 'صنّاع أفلام ومخرجون', 'أفلام', 'clapperboard', 'on_site', '5'),
  ('drone', 'Drone operators', 'Drone', 'مشغّلو درون', 'درون', 'drone', 'on_site', '6'),
  ('content_creator', 'Content creators', 'Content', 'صنّاع محتوى', 'محتوى', 'sparkles', 'on_site', '7'),
  ('motion', 'Motion & animation', 'Motion', 'موشن ورسوم متحركة', 'موشن', 'play-circle', 'remote', '8'),
  ('public_relations', 'Public relations', 'PR', 'علاقات عامة', 'علاقات عامة', 'megaphone', 'remote', '9'),
  ('marketing', 'Marketing', 'Marketing', 'تسويق', 'تسويق', 'trending-up', 'remote', '10'),
  ('journalism', 'Journalism', 'Journalism', 'صحافة', 'صحافة', 'newspaper', 'on_site', '11'),
  ('advertising', 'Advertising', 'Ads', 'إعلان', 'إعلانات', 'target', 'remote', '12'),
  ('interior_design', 'Interior design', 'Interior', 'تصميم داخلي', 'ديكور', 'sofa', 'on_site', '13'),
  ('ai_creator', 'AI creators', 'AI', 'مبدعو الذكاء الاصطناعي', 'ذكاء اصطناعي', 'bot', 'remote', '14')
on conflict (id) do update set name_en = excluded.name_en, short_en = excluded.short_en, name_ar = excluded.name_ar, short_ar = excluded.short_ar, icon = excluded.icon, work_mode = excluded.work_mode, sort = excluded.sort;

insert into public.preset_questions (id, category_id, text_en, text_ar, sort) values
  ('photo_drone', 'photographer', 'Do you offer drone shots?', 'هل تقدّم لقطات بالدرون؟', '1'),
  ('photo_album', 'photographer', 'Is a printed album included?', 'هل الألبوم المطبوع مشمول؟', '2'),
  ('photo_teaser', 'photographer', 'Can you deliver a teaser within a week?', 'هل يمكنك تسليم معاينة خلال أسبوع؟', '3'),
  ('photo_second', 'photographer', 'Do you bring a second shooter?', 'هل تحضر مصوّراً ثانياً؟', '4'),
  ('photo_raw', 'photographer', 'Are unedited (RAW) files included?', 'هل الملفات الخام غير المعدّلة مشمولة؟', '5'),
  ('video_highlight', 'videographer', 'Is a highlight film included?', 'هل فيلم اللقطات المميزة مشمول؟', '1'),
  ('video_full', 'videographer', 'Do you film the full ceremony?', 'هل تصوّر الحفل كاملاً؟', '2'),
  ('video_drone', 'videographer', 'Do you offer drone footage?', 'هل تقدّم تصويراً بالدرون؟', '3'),
  ('video_sde', 'videographer', 'Can you do a same-day edit?', 'هل يمكنك المونتاج في اليوم نفسه؟', '4'),
  ('video_second', 'videographer', 'Is a second camera operator included?', 'هل مصوّر ثانٍ مشمول؟', '5'),
  ('edit_color', 'editor', 'Is color grading included?', 'هل تصحيح الألوان مشمول؟', '1'),
  ('edit_subs', 'editor', 'Are subtitles included?', 'هل الترجمة المكتوبة مشمولة؟', '2'),
  ('edit_revisions', 'editor', 'Are 2 or more revision rounds included?', 'هل جولتا تعديل أو أكثر مشمولتان؟', '3'),
  ('edit_fast', 'editor', 'Can you deliver within 7 days?', 'هل يمكنك التسليم خلال 7 أيام؟', '4'),
  ('edit_music', 'editor', 'Is licensed music included?', 'هل الموسيقى المرخّصة مشمولة؟', '5'),
  ('design_source', 'designer', 'Are source files included?', 'هل الملفات المصدرية مشمولة؟', '1'),
  ('design_revisions', 'designer', 'Are 2 or more revision rounds included?', 'هل جولتا تعديل أو أكثر مشمولتان؟', '2'),
  ('design_print', 'designer', 'Is a print-ready version included?', 'هل نسخة جاهزة للطباعة مشمولة؟', '3'),
  ('design_fast', 'designer', 'Can you deliver within 7 days?', 'هل يمكنك التسليم خلال 7 أيام؟', '4'),
  ('design_social', 'designer', 'Are social media sizes included?', 'هل مقاسات السوشيال ميديا مشمولة؟', '5'),
  ('film_script', 'filmmaker', 'Is scriptwriting included?', 'هل كتابة السيناريو مشمولة؟', '1'),
  ('film_casting', 'filmmaker', 'Is casting included?', 'هل اختيار الممثلين مشمول؟', '2'),
  ('film_gear', 'filmmaker', 'Is equipment included?', 'هل المعدّات مشمولة؟', '3'),
  ('film_post', 'filmmaker', 'Is post-production included?', 'هل مرحلة ما بعد الإنتاج مشمولة؟', '4'),
  ('film_permits', 'filmmaker', 'Can you handle location permits?', 'هل يمكنك تأمين تصاريح التصوير؟', '5'),
  ('drone_permit', 'drone', 'Can you handle the flight permit?', 'هل يمكنك تأمين تصريح الطيران؟', '1'),
  ('drone_4k', 'drone', 'Is 4K footage included?', 'هل التصوير بدقة 4K مشمول؟', '2'),
  ('drone_edit', 'drone', 'Is edited footage included?', 'هل الفيديو المُعدّل مشمول؟', '3'),
  ('drone_photos', 'drone', 'Are still photos included?', 'هل الصور الثابتة مشمولة؟', '4'),
  ('content_post', 'content_creator', 'Will you post on your own accounts?', 'هل ستنشر على حساباتك الخاصة؟', '1'),
  ('content_script', 'content_creator', 'Is scripting included?', 'هل كتابة النص مشمولة؟', '2'),
  ('content_edit', 'content_creator', 'Is editing included?', 'هل المونتاج مشمول؟', '3'),
  ('content_raw', 'content_creator', 'Are raw clips included?', 'هل المقاطع الخام مشمولة؟', '4'),
  ('motion_vo', 'motion', 'Is voice-over included?', 'هل التعليق الصوتي مشمول؟', '1'),
  ('motion_music', 'motion', 'Is licensed music included?', 'هل الموسيقى المرخّصة مشمولة؟', '2'),
  ('motion_revisions', 'motion', 'Are 2 or more revision rounds included?', 'هل جولتا تعديل أو أكثر مشمولتان؟', '3'),
  ('motion_source', 'motion', 'Are project files included?', 'هل ملفات المشروع مشمولة؟', '4'),
  ('pr_media_list', 'public_relations', 'Do you have your own media and journalist contacts?', 'هل لديك علاقات خاصة مع وسائل الإعلام والصحفيين؟', '1'),
  ('pr_press_release', 'public_relations', 'Is writing the press release included?', 'هل كتابة البيان الصحفي مشمولة؟', '2'),
  ('pr_report', 'public_relations', 'Will I get a coverage report at the end?', 'هل سأحصل على تقرير بالتغطية في النهاية؟', '3'),
  ('mkt_ad_budget', 'marketing', 'Is the ad budget included in your price or paid separately?', 'هل ميزانية الإعلانات ضمن سعرك أم تُدفع بشكل منفصل؟', '1'),
  ('mkt_reports', 'marketing', 'How often will I get performance reports?', 'كل كم مرة سأحصل على تقارير الأداء؟', '2'),
  ('mkt_platforms', 'marketing', 'Which platforms will you manage?', 'ما المنصات التي ستديرها؟', '3'),
  ('jrn_publish', 'journalism', 'Where will the piece be published?', 'أين سيُنشر العمل؟', '1'),
  ('jrn_equipment', 'journalism', 'Do you bring your own camera and audio equipment?', 'هل تحضر معدّات التصوير والصوت الخاصة بك؟', '2'),
  ('jrn_revisions', 'journalism', 'Can I review the piece before it''s published?', 'هل يمكنني مراجعة العمل قبل نشره؟', '3'),
  ('adv_ad_spend', 'advertising', 'Is the ad spend included in your price?', 'هل تكلفة عرض الإعلانات مشمولة في سعرك؟', '1'),
  ('adv_creatives', 'advertising', 'Do you create the ad visuals and copy too?', 'هل تصمّم الإعلانات وتكتب نصوصها أيضًا؟', '2'),
  ('adv_results', 'advertising', 'Which results will you track and report?', 'ما النتائج التي ستتابعها وتقدّم تقارير عنها؟', '3'),
  ('int_site_visits', 'interior_design', 'How many site visits are included?', 'كم زيارة للموقع مشمولة؟', '1'),
  ('int_3d', 'interior_design', 'Are 3D renders included?', 'هل التصاميم ثلاثية الأبعاد مشمولة؟', '2'),
  ('int_execution', 'interior_design', 'Do you also supervise the execution?', 'هل تشرف على التنفيذ أيضًا؟', '3'),
  ('ai_rights', 'ai_creator', 'Can I use the results commercially?', 'هل يمكنني استخدام النتائج تجاريًا؟', '1'),
  ('ai_tools', 'ai_creator', 'Which AI tools do you use?', 'ما أدوات الذكاء الاصطناعي التي تستخدمها؟', '2'),
  ('ai_revisions', 'ai_creator', 'How many revisions are included?', 'كم تعديلًا مشمولًا؟', '3')
on conflict (id) do update set category_id = excluded.category_id, text_en = excluded.text_en, text_ar = excluded.text_ar, sort = excluded.sort;

insert into public.specialties (id, category_id, name_en, name_ar, sort) values
  ('photographer.portrait_photographer', 'photographer', 'Portrait Photographer', 'مصوّر بورتريه', '1'),
  ('photographer.product_photographer', 'photographer', 'Product Photographer', 'مصوّر منتجات', '2'),
  ('photographer.event_photographer', 'photographer', 'Event Photographer', 'مصوّر مناسبات', '3'),
  ('photographer.fashion_photographer', 'photographer', 'Fashion Photographer', 'مصوّر أزياء', '4'),
  ('photographer.real_estate_photographer', 'photographer', 'Real Estate Photographer', 'مصوّر عقارات', '5'),
  ('photographer.food_photographer', 'photographer', 'Food Photographer', 'مصوّر طعام', '6'),
  ('photographer.macro_photographer', 'photographer', 'Macro Photographer', 'مصوّر ماكرو', '7'),
  ('photographer.fine_art_photographer', 'photographer', 'Fine Art Photographer', 'مصوّر فنون جميلة', '8'),
  ('photographer.drone_and_aerial_photographer', 'photographer', 'Drone & Aerial Photographer', 'مصوّر جوي ودرون', '9'),
  ('photographer.photo_retoucher', 'photographer', 'Photo Retoucher', 'معدّل صور (ريتاتش)', '10'),
  ('videographer.commercial_videographer', 'videographer', 'Commercial Videographer', 'مصوّر فيديو تجاري', '1'),
  ('videographer.event_videographer', 'videographer', 'Event Videographer', 'مصوّر فيديو مناسبات', '2'),
  ('videographer.wedding_videographer', 'videographer', 'Wedding Videographer', 'مصوّر فيديو أعراس', '3'),
  ('videographer.music_video_videographer', 'videographer', 'Music Video Videographer', 'مصوّر فيديو كليب', '4'),
  ('videographer.corporate_videographer', 'videographer', 'Corporate Videographer', 'مصوّر فيديو للشركات', '5'),
  ('videographer.social_media_videographer', 'videographer', 'Social Media Videographer', 'مصوّر فيديو للسوشيال ميديا', '6'),
  ('videographer.reels_and_tiktok_creator', 'videographer', 'Reels & TikTok Creator', 'صانع ريلز وتيك توك', '7'),
  ('videographer.documentary_videographer', 'videographer', 'Documentary Videographer', 'مصوّر أفلام وثائقية', '8'),
  ('videographer.real_estate_videographer', 'videographer', 'Real Estate Videographer', 'مصوّر فيديو عقارات', '9'),
  ('videographer.food_and_beverage_videographer', 'videographer', 'Food & Beverage Videographer', 'مصوّر فيديو مطاعم ومشروبات', '10'),
  ('videographer.fashion_videographer', 'videographer', 'Fashion Videographer', 'مصوّر فيديو أزياء', '11'),
  ('videographer.sports_videographer', 'videographer', 'Sports Videographer', 'مصوّر فيديو رياضي', '12'),
  ('videographer.promotional_videographer', 'videographer', 'Promotional Videographer', 'مصوّر فيديو ترويجي', '13'),
  ('videographer.interview_videographer', 'videographer', 'Interview Videographer', 'مصوّر مقابلات', '14'),
  ('videographer.live_event_videographer', 'videographer', 'Live Event Videographer', 'مصوّر بث مباشر للمناسبات', '15'),
  ('videographer.behind_the_scenes_bts_videographer', 'videographer', 'Behind-the-Scenes (BTS) Videographer', 'مصوّر كواليس (BTS)', '16'),
  ('videographer.travel_and_lifestyle_videographer', 'videographer', 'Travel & Lifestyle Videographer', 'مصوّر فيديو سفر ولايف ستايل', '17'),
  ('editor.video_editor', 'editor', 'Video Editor', 'مونتير فيديو', '1'),
  ('editor.reels_and_tiktok_editor', 'editor', 'Reels & TikTok Editor', 'مونتير ريلز وتيك توك', '2'),
  ('editor.youtube_video_editor', 'editor', 'YouTube Video Editor', 'مونتير فيديو يوتيوب', '3'),
  ('editor.commercial_and_ads_editor', 'editor', 'Commercial & Ads Editor', 'مونتير إعلانات تجارية', '4'),
  ('editor.wedding_and_event_editor', 'editor', 'Wedding & Event Editor', 'مونتير أعراس ومناسبات', '5'),
  ('editor.film_and_documentary_editor', 'editor', 'Film & Documentary Editor', 'مونتير أفلام ووثائقيات', '6'),
  ('editor.music_video_editor', 'editor', 'Music Video Editor', 'مونتير فيديو كليب', '7'),
  ('editor.corporate_video_editor', 'editor', 'Corporate Video Editor', 'مونتير فيديو شركات', '8'),
  ('editor.colorist_color_grading', 'editor', 'Colorist (Color Grading)', 'ملوّن (تصحيح ألوان)', '9'),
  ('editor.sound_editor_and_audio_mixer', 'editor', 'Sound Editor & Audio Mixer', 'محرّر صوت ومكساج', '10'),
  ('editor.vfx_and_compositing_editor', 'editor', 'VFX & Compositing Editor', 'محرّر مؤثرات بصرية ودمج (VFX)', '11'),
  ('editor.trailer_and_promo_editor', 'editor', 'Trailer & Promo Editor', 'مونتير تريلر وبرومو', '12'),
  ('editor.gaming_and_highlight_editor', 'editor', 'Gaming & Highlight Editor', 'مونتير ألعاب ولقطات مميّزة', '13'),
  ('editor.podcast_video_editor', 'editor', 'Podcast Video Editor', 'مونتير بودكاست', '14'),
  ('editor.green_screen_and_rotoscoping_specialist', 'editor', 'Green Screen & Rotoscoping Specialist', 'اختصاصي كروما وروتوسكوب', '15'),
  ('designer.graphic_designer', 'designer', 'Graphic Designer', 'مصمّم غرافيك', '1'),
  ('designer.brand_identity_and_logo_designer', 'designer', 'Brand Identity & Logo Designer', 'مصمّم هوية بصرية وشعارات', '2'),
  ('designer.social_media_designer', 'designer', 'Social Media Designer', 'مصمّم سوشيال ميديا', '3'),
  ('designer.ui_ux_designer', 'designer', 'UI/UX Designer', 'مصمّم واجهات وتجربة مستخدم (UI/UX)', '4'),
  ('designer.web_designer', 'designer', 'Web Designer', 'مصمّم مواقع', '5'),
  ('designer.packaging_designer', 'designer', 'Packaging Designer', 'مصمّم تغليف', '6'),
  ('designer.print_and_editorial_designer', 'designer', 'Print & Editorial Designer', 'مصمّم مطبوعات ونشر', '7'),
  ('designer.poster_and_flyer_designer', 'designer', 'Poster & Flyer Designer', 'مصمّم بوسترات ومنشورات', '8'),
  ('designer.typography_and_lettering_artist', 'designer', 'Typography & Lettering Artist', 'فنان طباعة وخطوط', '9'),
  ('designer.illustrator', 'designer', 'Illustrator', 'رسّام توضيحي', '10'),
  ('designer.digital_artist_and_concept_artist', 'designer', 'Digital Artist & Concept Artist', 'فنان رقمي ومصمّم مفاهيم', '11'),
  ('designer.3d_designer_and_modeler', 'designer', '3D Designer & Modeler', 'مصمّم ومجسّم ثلاثي الأبعاد', '12'),
  ('designer.photo_manipulation_and_retouching_artist', 'designer', 'Photo Manipulation & Retouching Artist', 'فنان تعديل ودمج صور', '13'),
  ('designer.presentation_and_pitch_deck_designer', 'designer', 'Presentation & Pitch Deck Designer', 'مصمّم عروض تقديمية', '14'),
  ('designer.merch_and_apparel_designer', 'designer', 'Merch & Apparel Designer', 'مصمّم ملابس ومنتجات ترويجية', '15'),
  ('designer.thumbnail_designer', 'designer', 'Thumbnail Designer', 'مصمّم صور مصغّرة (Thumbnails)', '16'),
  ('designer.infographic_designer', 'designer', 'Infographic Designer', 'مصمّم إنفوغرافيك', '17'),
  ('designer.environmental_and_signage_designer', 'designer', 'Environmental & Signage Designer', 'مصمّم لافتات وبيئات', '18'),
  ('filmmaker.film_director', 'filmmaker', 'Film Director', 'مخرج أفلام', '1'),
  ('filmmaker.assistant_director_1st_ad_2nd_ad', 'filmmaker', 'Assistant Director (1st AD / 2nd AD)', 'مساعد مخرج (أول / ثاني)', '2'),
  ('filmmaker.director_of_photography_dp_cinematographer', 'filmmaker', 'Director of Photography (DP / Cinematographer)', 'مدير تصوير (DP)', '3'),
  ('filmmaker.camera_operator', 'filmmaker', 'Camera Operator', 'مشغّل كاميرا', '4'),
  ('filmmaker.focus_puller_1st_assistant_camera', 'filmmaker', 'Focus Puller (1st Assistant Camera)', 'مساعد كاميرا أول (فوكس)', '5'),
  ('filmmaker.screenwriter_and_scriptwriter', 'filmmaker', 'Screenwriter & Scriptwriter', 'كاتب سيناريو', '6'),
  ('filmmaker.film_producer', 'filmmaker', 'Film Producer', 'منتج أفلام', '7'),
  ('filmmaker.line_producer_and_production_manager', 'filmmaker', 'Line Producer & Production Manager', 'منتج منفّذ ومدير إنتاج', '8'),
  ('filmmaker.production_designer_and_art_director', 'filmmaker', 'Production Designer & Art Director', 'مصمّم إنتاج ومدير فني', '9'),
  ('filmmaker.set_designer_and_prop_master', 'filmmaker', 'Set Designer & Prop Master', 'مصمّم ديكور ومسؤول إكسسوارات', '10'),
  ('filmmaker.wardrobe_stylist_and_costume_designer', 'filmmaker', 'Wardrobe Stylist & Costume Designer', 'مصمّم أزياء ومنسّق ملابس', '11'),
  ('filmmaker.makeup_and_sfx_makeup_artist', 'filmmaker', 'Makeup & SFX Makeup Artist', 'خبير مكياج ومكياج مؤثرات', '12'),
  ('filmmaker.gaffer_and_lighting_technician', 'filmmaker', 'Gaffer & Lighting Technician', 'فني إضاءة (Gaffer)', '13'),
  ('filmmaker.key_grip_and_dolly_grip', 'filmmaker', 'Key Grip & Dolly Grip', 'فني معدّات تصوير (Grip)', '14'),
  ('filmmaker.production_sound_mixer_and_boom_operator', 'filmmaker', 'Production Sound Mixer & Boom Operator', 'مهندس صوت ومشغّل ميكروفون بوم', '15'),
  ('filmmaker.casting_director', 'filmmaker', 'Casting Director', 'مدير كاستينغ', '16'),
  ('filmmaker.location_manager_and_location_scout', 'filmmaker', 'Location Manager & Location Scout', 'مدير ومستكشف مواقع تصوير', '17'),
  ('filmmaker.storyboard_artist', 'filmmaker', 'Storyboard Artist', 'رسّام ستوريبورد', '18'),
  ('filmmaker.script_supervisor', 'filmmaker', 'Script Supervisor', 'مشرف سكريبت (راكور)', '19'),
  ('filmmaker.stunt_coordinator', 'filmmaker', 'Stunt Coordinator', 'منسّق مشاهد خطرة', '20'),
  ('drone.drone_pilot_and_operator', 'drone', 'Drone Pilot & Operator', 'طيّار ومشغّل درون', '1'),
  ('drone.fpv_drone_pilot', 'drone', 'FPV Drone Pilot', 'طيّار درون FPV', '2'),
  ('drone.aerial_cinematographer', 'drone', 'Aerial Cinematographer', 'مصوّر سينمائي جوي', '3'),
  ('drone.aerial_photographer', 'drone', 'Aerial Photographer', 'مصوّر جوي', '4'),
  ('drone.commercial_drone_videographer', 'drone', 'Commercial Drone Videographer', 'مصوّر فيديو درون تجاري', '5'),
  ('drone.real_estate_drone_operator', 'drone', 'Real Estate Drone Operator', 'مشغّل درون للعقارات', '6'),
  ('drone.event_and_wedding_drone_operator', 'drone', 'Event & Wedding Drone Operator', 'مشغّل درون للأعراس والمناسبات', '7'),
  ('drone.action_and_sports_drone_pilot', 'drone', 'Action & Sports Drone Pilot', 'طيّار درون للرياضة والأكشن', '8'),
  ('drone.cinewhoop_and_indoor_drone_pilot', 'drone', 'Cinewhoop & Indoor Drone Pilot', 'طيّار درون داخلي (Cinewhoop)', '9'),
  ('drone.thermal_and_inspection_drone_operator', 'drone', 'Thermal & Inspection Drone Operator', 'مشغّل درون حراري وفحص', '10'),
  ('drone.mapping_and_surveying_drone_specialist', 'drone', 'Mapping & Surveying Drone Specialist', 'اختصاصي مسح ورسم خرائط بالدرون', '11'),
  ('drone.drone_camera_operator_dual_operator_setup', 'drone', 'Drone Camera Operator (Dual-Operator Setup)', 'مشغّل كاميرا درون (تشغيل ثنائي)', '12'),
  ('drone.aerial_post_production_and_stabilization_special', 'drone', 'Aerial Post-Production & Stabilization Specialist', 'اختصاصي مونتاج وتثبيت لقطات جوية', '13'),
  ('content_creator.content_creator', 'content_creator', 'Content Creator', 'صانع محتوى', '1'),
  ('content_creator.social_media_manager', 'content_creator', 'Social Media Manager', 'مدير سوشيال ميديا', '2'),
  ('content_creator.social_media_strategist', 'content_creator', 'Social Media Strategist', 'استراتيجي سوشيال ميديا', '3'),
  ('content_creator.content_strategist', 'content_creator', 'Content Strategist', 'استراتيجي محتوى', '4'),
  ('content_creator.copywriter', 'content_creator', 'Copywriter', 'كاتب محتوى إعلاني', '5'),
  ('content_creator.scriptwriter_reels_tiktok_and_youtube', 'content_creator', 'Scriptwriter (Reels, TikTok & YouTube)', 'كاتب سكريبت (ريلز وتيك توك ويوتيوب)', '6'),
  ('content_creator.ugc_creator_user_generated_content', 'content_creator', 'UGC Creator (User-Generated Content)', 'صانع محتوى UGC', '7'),
  ('content_creator.brand_ambassador_and_on_camera_presenter', 'content_creator', 'Brand Ambassador & On-Camera Presenter', 'سفير علامة تجارية ومقدّم أمام الكاميرا', '8'),
  ('content_creator.voiceover_artist', 'content_creator', 'Voiceover Artist', 'مؤدّي تعليق صوتي', '9'),
  ('content_creator.podcast_producer_and_host', 'content_creator', 'Podcast Producer & Host', 'منتج ومقدّم بودكاست', '10'),
  ('content_creator.youtube_channel_manager_and_strategist', 'content_creator', 'YouTube Channel Manager & Strategist', 'مدير واستراتيجي قنوات يوتيوب', '11'),
  ('content_creator.influencer_and_talent_manager', 'content_creator', 'Influencer & Talent Manager', 'مدير مؤثرين ومواهب', '12'),
  ('content_creator.community_manager', 'content_creator', 'Community Manager', 'مدير مجتمع (Community)', '13'),
  ('content_creator.creative_director_social_and_digital', 'content_creator', 'Creative Director (Social & Digital)', 'مدير إبداعي (سوشيال وديجيتال)', '14'),
  ('content_creator.content_marketing_specialist', 'content_creator', 'Content Marketing Specialist', 'اختصاصي تسويق بالمحتوى', '15'),
  ('content_creator.trend_researcher_and_viral_content_specialist', 'content_creator', 'Trend Researcher & Viral Content Specialist', 'باحث ترندات واختصاصي محتوى فيرال', '16'),
  ('content_creator.blog_and_article_writer', 'content_creator', 'Blog & Article Writer', 'كاتب مدوّنات ومقالات', '17'),
  ('content_creator.newsletter_and_email_copywriter', 'content_creator', 'Newsletter & Email Copywriter', 'كاتب نشرات ورسائل بريدية', '18'),
  ('motion.motion_designer_and_motion_graphics_artist', 'motion', 'Motion Designer & Motion Graphics Artist', 'مصمّم موشن غرافيك', '1'),
  ('motion.2d_animator', 'motion', '2D Animator', 'رسّام رسوم متحركة ثنائية الأبعاد', '2'),
  ('motion.3d_animator', 'motion', '3D Animator', 'رسّام رسوم متحركة ثلاثية الأبعاد', '3'),
  ('motion.3d_motion_designer', 'motion', '3D Motion Designer', 'مصمّم موشن ثلاثي الأبعاد', '4'),
  ('motion.kinetic_typography_artist', 'motion', 'Kinetic Typography Artist', 'فنان نصوص متحركة', '5'),
  ('motion.title_sequence_and_intro_designer', 'motion', 'Title Sequence & Intro Designer', 'مصمّم مقدّمات وعناوين', '6'),
  ('motion.logo_animator', 'motion', 'Logo Animator', 'محرّك شعارات (Logo Animation)', '7'),
  ('motion.explainer_video_animator', 'motion', 'Explainer Video Animator', 'صانع فيديوهات شرح متحركة', '8'),
  ('motion.ui_ux_motion_designer_micro_interactions', 'motion', 'UI/UX Motion Designer (Micro-Interactions)', 'مصمّم حركة واجهات (UI/UX)', '9'),
  ('motion.character_animator_and_rigger', 'motion', 'Character Animator & Rigger', 'محرّك ومجهّز شخصيات', '10'),
  ('motion.broadcast_and_tv_graphics_designer', 'motion', 'Broadcast & TV Graphics Designer', 'مصمّم غرافيك تلفزيوني', '11'),
  ('motion.vfx_and_motion_tracking_artist', 'motion', 'VFX & Motion Tracking Artist', 'فنان مؤثرات بصرية وتتبّع حركة', '12'),
  ('motion.social_media_motion_graphics_artist', 'motion', 'Social Media Motion Graphics Artist', 'مصمّم موشن للسوشيال ميديا', '13'),
  ('motion.infographic_and_data_visualization_animator', 'motion', 'Infographic & Data Visualization Animator', 'محرّك إنفوغرافيك وبيانات', '14'),
  ('motion.whiteboard_animator', 'motion', 'Whiteboard Animator', 'صانع رسوم متحركة بأسلوب السبورة', '15'),
  ('motion.projection_mapping_and_stage_visuals_artist', 'motion', 'Projection Mapping & Stage Visuals Artist', 'فنان إسقاط ضوئي ومؤثرات مسرح', '16'),
  ('public_relations.public_relations_specialist', 'public_relations', 'Public Relations Specialist', 'اختصاصي علاقات عامة', '1'),
  ('public_relations.pr_manager_and_account_director', 'public_relations', 'PR Manager & Account Director', 'مدير علاقات عامة وحسابات', '2'),
  ('public_relations.media_relations_specialist', 'public_relations', 'Media Relations Specialist', 'اختصاصي علاقات إعلامية', '3'),
  ('public_relations.press_release_writer', 'public_relations', 'Press Release Writer', 'كاتب بيانات صحفية', '4'),
  ('public_relations.brand_communications_manager', 'public_relations', 'Brand Communications Manager', 'مدير تواصل للعلامة التجارية', '5'),
  ('public_relations.crisis_communications_specialist', 'public_relations', 'Crisis Communications Specialist', 'اختصاصي تواصل في الأزمات', '6'),
  ('public_relations.talent_and_celebrity_publicist', 'public_relations', 'Talent & Celebrity Publicist', 'مسؤول دعاية للمشاهير والمواهب', '7'),
  ('public_relations.influencer_relations_and_seeding_specialist', 'public_relations', 'Influencer Relations & Seeding Specialist', 'اختصاصي علاقات مؤثرين وإرسال منتجات', '8'),
  ('public_relations.event_pr_and_launch_coordinator', 'public_relations', 'Event PR & Launch Coordinator', 'منسّق علاقات عامة للمناسبات والإطلاقات', '9'),
  ('public_relations.corporate_communications_specialist', 'public_relations', 'Corporate Communications Specialist', 'اختصاصي تواصل مؤسسي', '10'),
  ('public_relations.sponsorship_and_partnerships_manager', 'public_relations', 'Sponsorship & Partnerships Manager', 'مدير رعايات وشراكات', '11'),
  ('public_relations.spokesperson_and_media_trainer', 'public_relations', 'Spokesperson & Media Trainer', 'متحدّث رسمي ومدرّب إعلامي', '12'),
  ('public_relations.reputation_management_specialist', 'public_relations', 'Reputation Management Specialist', 'اختصاصي إدارة السمعة', '13'),
  ('public_relations.community_and_stakeholder_relations_officer', 'public_relations', 'Community & Stakeholder Relations Officer', 'مسؤول علاقات مجتمعية', '14'),
  ('public_relations.digital_pr_and_outreach_specialist', 'public_relations', 'Digital PR & Outreach Specialist', 'اختصاصي علاقات عامة رقمية وتواصل', '15'),
  ('marketing.digital_marketing_specialist', 'marketing', 'Digital Marketing Specialist', 'اختصاصي تسويق رقمي', '1'),
  ('marketing.marketing_manager_and_strategist', 'marketing', 'Marketing Manager & Strategist', 'مدير واستراتيجي تسويق', '2'),
  ('marketing.performance_marketing_specialist', 'marketing', 'Performance Marketing Specialist', 'اختصاصي تسويق بالأداء', '3'),
  ('marketing.media_buyer_meta_google_and_tiktok_ads', 'marketing', 'Media Buyer (Meta, Google & TikTok Ads)', 'مشتري إعلانات (ميتا وغوغل وتيك توك)', '4'),
  ('marketing.seo_specialist_search_engine_optimization', 'marketing', 'SEO Specialist (Search Engine Optimization)', 'اختصاصي تحسين محركات البحث (SEO)', '5'),
  ('marketing.sem_and_ppc_specialist_paid_search', 'marketing', 'SEM & PPC Specialist (Paid Search)', 'اختصاصي إعلانات البحث المدفوعة (SEM/PPC)', '6'),
  ('marketing.growth_hacker_and_growth_marketer', 'marketing', 'Growth Hacker & Growth Marketer', 'اختصاصي نمو (Growth)', '7'),
  ('marketing.brand_manager_and_brand_strategist', 'marketing', 'Brand Manager & Brand Strategist', 'مدير واستراتيجي علامة تجارية', '8'),
  ('marketing.email_marketing_and_crm_specialist', 'marketing', 'Email Marketing & CRM Specialist', 'اختصاصي تسويق بالبريد وإدارة علاقات العملاء', '9'),
  ('marketing.affiliate_marketing_manager', 'marketing', 'Affiliate Marketing Manager', 'مدير تسويق بالعمولة', '10'),
  ('marketing.influencer_marketing_specialist', 'marketing', 'Influencer Marketing Specialist', 'اختصاصي تسويق عبر المؤثرين', '11'),
  ('marketing.market_research_and_consumer_insights_analyst', 'marketing', 'Market Research & Consumer Insights Analyst', 'محلّل أبحاث سوق وسلوك مستهلك', '12'),
  ('marketing.e_commerce_marketing_specialist', 'marketing', 'E-commerce Marketing Specialist', 'اختصاصي تسويق للمتاجر الإلكترونية', '13'),
  ('marketing.product_marketing_manager_pmm', 'marketing', 'Product Marketing Manager (PMM)', 'مدير تسويق منتجات', '14'),
  ('marketing.conversion_rate_optimization_cro_specialist', 'marketing', 'Conversion Rate Optimization (CRO) Specialist', 'اختصاصي تحسين معدّل التحويل (CRO)', '15'),
  ('marketing.campaign_manager', 'marketing', 'Campaign Manager', 'مدير حملات', '16'),
  ('marketing.marketing_data_and_analytics_specialist', 'marketing', 'Marketing Data & Analytics Specialist', 'اختصاصي بيانات وتحليلات تسويقية', '17'),
  ('marketing.experiential_and_event_marketing_coordinator', 'marketing', 'Experiential & Event Marketing Coordinator', 'منسّق تسويق تجريبي ومناسبات', '18'),
  ('journalism.journalist_and_reporter', 'journalism', 'Journalist & Reporter', 'صحفي ومراسل', '1'),
  ('journalism.broadcast_journalist_tv_and_radio', 'journalism', 'Broadcast Journalist (TV & Radio)', 'صحفي إذاعي وتلفزيوني', '2'),
  ('journalism.news_anchor_and_presenter', 'journalism', 'News Anchor & Presenter', 'مذيع ومقدّم أخبار', '3'),
  ('journalism.field_reporter_and_correspondent', 'journalism', 'Field Reporter & Correspondent', 'مراسل ميداني', '4'),
  ('journalism.investigative_journalist', 'journalism', 'Investigative Journalist', 'صحفي استقصائي', '5'),
  ('journalism.photojournalist', 'journalism', 'Photojournalist', 'مصوّر صحفي', '6'),
  ('journalism.video_journalist_vj_and_multimedia_journalist_mm', 'journalism', 'Video Journalist (VJ) & Multimedia Journalist (MMJ)', 'صحفي فيديو ووسائط متعددة', '7'),
  ('journalism.news_producer_and_field_producer', 'journalism', 'News Producer & Field Producer', 'منتج أخبار ومنتج ميداني', '8'),
  ('journalism.news_editor_and_managing_editor', 'journalism', 'News Editor & Managing Editor', 'محرّر أخبار ومدير تحرير', '9'),
  ('journalism.assignment_editor', 'journalism', 'Assignment Editor', 'محرّر تكليفات', '10'),
  ('journalism.news_writer_and_broadcast_scriptwriter', 'journalism', 'News Writer & Broadcast Scriptwriter', 'كاتب أخبار ونصوص إذاعية', '11'),
  ('journalism.feature_writer_and_columnist', 'journalism', 'Feature Writer & Columnist', 'كاتب تقارير وكاتب عمود', '12'),
  ('journalism.political_and_current_affairs_journalist', 'journalism', 'Political & Current Affairs Journalist', 'صحفي سياسي وشؤون جارية', '13'),
  ('journalism.business_and_financial_journalist', 'journalism', 'Business & Financial Journalist', 'صحفي اقتصادي ومالي', '14'),
  ('journalism.sports_journalist_and_commentator', 'journalism', 'Sports Journalist & Commentator', 'صحفي ومعلّق رياضي', '15'),
  ('journalism.entertainment_and_culture_journalist', 'journalism', 'Entertainment & Culture Journalist', 'صحفي فن وثقافة', '16'),
  ('journalism.tech_and_science_journalist', 'journalism', 'Tech & Science Journalist', 'صحفي تكنولوجيا وعلوم', '17'),
  ('journalism.fact_checker_and_news_researcher', 'journalism', 'Fact-Checker & News Researcher', 'مدقّق معلومات وباحث أخبار', '18'),
  ('journalism.digital_and_social_news_editor', 'journalism', 'Digital & Social News Editor', 'محرّر أخبار رقمية وسوشيال', '19'),
  ('journalism.documentary_and_news_segment_producer', 'journalism', 'Documentary & News Segment Producer', 'منتج وثائقيات وتقارير إخبارية', '20'),
  ('advertising.advertising_specialist_and_ad_strategist', 'advertising', 'Advertising Specialist & Ad Strategist', 'اختصاصي واستراتيجي إعلانات', '1'),
  ('advertising.creative_ad_director', 'advertising', 'Creative Ad Director', 'مدير إبداعي للإعلانات', '2'),
  ('advertising.creative_ad_specialist', 'advertising', 'Creative Ad Specialist', 'اختصاصي إعلانات إبداعية', '3'),
  ('advertising.media_buyer_meta_google_and_tiktok_ads', 'advertising', 'Media Buyer (Meta, Google & TikTok Ads)', 'مشتري إعلانات (ميتا وغوغل وتيك توك)', '4'),
  ('advertising.performance_ad_specialist', 'advertising', 'Performance Ad Specialist', 'اختصاصي إعلانات الأداء', '5'),
  ('advertising.paid_search_specialist_ppc_and_sem', 'advertising', 'Paid Search Specialist (PPC & SEM)', 'اختصاصي إعلانات البحث المدفوعة', '6'),
  ('advertising.display_and_programmatic_ad_specialist', 'advertising', 'Display & Programmatic Ad Specialist', 'اختصاصي إعلانات العرض والبرمجية', '7'),
  ('advertising.out_of_home_ooh_and_billboard_ad_specialist', 'advertising', 'Out-of-Home (OOH) & Billboard Ad Specialist', 'اختصاصي إعلانات طرقية ولوحات', '8'),
  ('advertising.tv_and_radio_commercial_producer', 'advertising', 'TV & Radio Commercial Producer', 'منتج إعلانات تلفزيونية وإذاعية', '9'),
  ('advertising.ad_copywriter_and_scriptwriter', 'advertising', 'Ad Copywriter & Scriptwriter', 'كاتب نصوص وسيناريو إعلانات', '10'),
  ('advertising.campaign_manager', 'advertising', 'Campaign Manager', 'مدير حملات إعلانية', '11'),
  ('advertising.ad_account_executive', 'advertising', 'Ad Account Executive', 'مسؤول حسابات إعلانية', '12'),
  ('advertising.sponsorship_and_brand_integration_specialist', 'advertising', 'Sponsorship & Brand Integration Specialist', 'اختصاصي رعايات ودمج علامات تجارية', '13'),
  ('advertising.native_advertising_specialist', 'advertising', 'Native Advertising Specialist', 'اختصاصي إعلانات مدمجة (Native)', '14'),
  ('advertising.ad_analytics_and_attribution_specialist', 'advertising', 'Ad Analytics & Attribution Specialist', 'اختصاصي تحليل ونسب نتائج الإعلانات', '15'),
  ('interior_design.interior_designer', 'interior_design', 'Interior Designer', 'مصمّم داخلي', '1'),
  ('interior_design.interior_architect', 'interior_design', 'Interior Architect', 'مهندس ديكور داخلي', '2'),
  ('interior_design.residential_interior_designer', 'interior_design', 'Residential Interior Designer', 'مصمّم داخلي للمنازل', '3'),
  ('interior_design.commercial_and_office_interior_designer', 'interior_design', 'Commercial & Office Interior Designer', 'مصمّم داخلي للمكاتب والمحلات', '4'),
  ('interior_design.hospitality_and_restaurant_interior_designer', 'interior_design', 'Hospitality & Restaurant Interior Designer', 'مصمّم داخلي للمطاعم والفنادق', '5'),
  ('interior_design.retail_and_storefront_designer', 'interior_design', 'Retail & Storefront Designer', 'مصمّم متاجر وواجهات', '6'),
  ('interior_design.3d_interior_visualizer_and_rendering_artist', 'interior_design', '3D Interior Visualizer & Rendering Artist', 'مصمّم مناظير داخلية ثلاثية الأبعاد', '7'),
  ('interior_design.space_planner', 'interior_design', 'Space Planner', 'مخطّط مساحات', '8'),
  ('interior_design.furniture_and_custom_millwork_designer', 'interior_design', 'Furniture & Custom Millwork Designer', 'مصمّم أثاث ونجارة حسب الطلب', '9'),
  ('interior_design.lighting_designer_interior_and_architectural', 'interior_design', 'Lighting Designer (Interior & Architectural)', 'مصمّم إضاءة (داخلية ومعمارية)', '10'),
  ('interior_design.kitchen_and_bath_designer', 'interior_design', 'Kitchen & Bath Designer', 'مصمّم مطابخ وحمّامات', '11'),
  ('interior_design.set_and_stage_interior_designer', 'interior_design', 'Set & Stage Interior Designer', 'مصمّم ديكور مسارح واستوديوهات', '12'),
  ('interior_design.exhibition_and_trade_show_booth_designer', 'interior_design', 'Exhibition & Trade Show Booth Designer', 'مصمّم أجنحة معارض', '13'),
  ('interior_design.color_and_materials_consultant_ffande_specialist', 'interior_design', 'Color & Materials Consultant (FF&E Specialist)', 'مستشار ألوان ومواد وتجهيزات (FF&E)', '14'),
  ('interior_design.interior_stylist_and_decorator', 'interior_design', 'Interior Stylist & Decorator', 'منسّق ديكور', '15'),
  ('interior_design.sustainable_and_biophilic_design_specialist', 'interior_design', 'Sustainable & Biophilic Design Specialist', 'اختصاصي تصميم مستدام وطبيعي', '16'),
  ('interior_design.cad_and_bim_drafter_autocad_and_revit', 'interior_design', 'CAD & BIM Drafter (AutoCAD & Revit)', 'رسّام هندسي (أوتوكاد وريفيت)', '17'),
  ('interior_design.renovation_and_fit_out_project_coordinator', 'interior_design', 'Renovation & Fit-Out Project Coordinator', 'منسّق مشاريع ترميم وتجهيز', '18'),
  ('ai_creator.ai_artist_and_generative_art_creator', 'ai_creator', 'AI Artist & Generative Art Creator', 'فنان ذكاء اصطناعي وفن توليدي', '1'),
  ('ai_creator.ai_video_generator_and_filmmaker', 'ai_creator', 'AI Video Generator & Filmmaker', 'صانع أفلام وفيديو بالذكاء الاصطناعي', '2'),
  ('ai_creator.ai_image_and_concept_art_creator', 'ai_creator', 'AI Image & Concept Art Creator', 'صانع صور ومفاهيم بالذكاء الاصطناعي', '3'),
  ('ai_creator.ai_prompt_engineer_visual_and_media', 'ai_creator', 'AI Prompt Engineer (Visual & Media)', 'مهندس أوامر (Prompts) للصور والوسائط', '4'),
  ('ai_creator.ai_commercial_and_ad_creator', 'ai_creator', 'AI Commercial & Ad Creator', 'صانع إعلانات بالذكاء الاصطناعي', '5'),
  ('ai_creator.ai_fashion_and_editorial_creator', 'ai_creator', 'AI Fashion & Editorial Creator', 'صانع محتوى أزياء بالذكاء الاصطناعي', '6'),
  ('ai_creator.ai_product_photography_and_mockup_creator', 'ai_creator', 'AI Product Photography & Mockup Creator', 'صانع صور منتجات ونماذج بالذكاء الاصطناعي', '7'),
  ('ai_creator.ai_avatar_and_virtual_influencer_creator', 'ai_creator', 'AI Avatar & Virtual Influencer Creator', 'صانع أفاتار ومؤثرين افتراضيين', '8'),
  ('ai_creator.ai_voiceover_and_voice_cloning_specialist', 'ai_creator', 'AI Voiceover & Voice Cloning Specialist', 'اختصاصي تعليق واستنساخ صوت بالذكاء الاصطناعي', '9'),
  ('ai_creator.ai_music_and_soundscape_producer', 'ai_creator', 'AI Music & Soundscape Producer', 'منتج موسيقى ومؤثرات صوتية بالذكاء الاصطناعي', '10'),
  ('ai_creator.ai_lip_sync_and_dubbing_specialist', 'ai_creator', 'AI Lip-Sync & Dubbing Specialist', 'اختصاصي دبلجة ومزامنة شفاه بالذكاء الاصطناعي', '11'),
  ('ai_creator.ai_upscaling_restoration_and_enhancement_special', 'ai_creator', 'AI Upscaling, Restoration & Enhancement Specialist', 'اختصاصي تحسين وترميم الصور والفيديو بالذكاء الاصطناعي', '12'),
  ('ai_creator.ai_3d_and_texture_generation_artist', 'ai_creator', 'AI 3D & Texture Generation Artist', 'فنان مجسّمات وخامات ثلاثية الأبعاد بالذكاء الاصطناعي', '13'),
  ('ai_creator.ai_storyboard_and_pre_visualization_artist', 'ai_creator', 'AI Storyboard & Pre-Visualization Artist', 'رسّام ستوريبورد وتصوّر مسبق بالذكاء الاصطناعي', '14'),
  ('ai_creator.ai_motion_and_animation_creator', 'ai_creator', 'AI Motion & Animation Creator', 'صانع رسوم متحركة بالذكاء الاصطناعي', '15'),
  ('ai_creator.ai_workflow_and_comfyui_specialist', 'ai_creator', 'AI Workflow & ComfyUI Specialist', 'اختصاصي سير عمل وComfyUI', '16'),
  ('ai_creator.ai_content_strategist_and_creative_director', 'ai_creator', 'AI Content Strategist & Creative Director', 'استراتيجي محتوى ومدير إبداعي بالذكاء الاصطناعي', '17')
on conflict (id) do update set category_id = excluded.category_id, name_en = excluded.name_en, name_ar = excluded.name_ar, sort = excluded.sort;

-- Specialties removed from the list disappear (creatives who had them lose them).
delete from public.specialties where id not in ('photographer.portrait_photographer', 'photographer.product_photographer', 'photographer.event_photographer', 'photographer.fashion_photographer', 'photographer.real_estate_photographer', 'photographer.food_photographer', 'photographer.macro_photographer', 'photographer.fine_art_photographer', 'photographer.drone_and_aerial_photographer', 'photographer.photo_retoucher', 'videographer.commercial_videographer', 'videographer.event_videographer', 'videographer.wedding_videographer', 'videographer.music_video_videographer', 'videographer.corporate_videographer', 'videographer.social_media_videographer', 'videographer.reels_and_tiktok_creator', 'videographer.documentary_videographer', 'videographer.real_estate_videographer', 'videographer.food_and_beverage_videographer', 'videographer.fashion_videographer', 'videographer.sports_videographer', 'videographer.promotional_videographer', 'videographer.interview_videographer', 'videographer.live_event_videographer', 'videographer.behind_the_scenes_bts_videographer', 'videographer.travel_and_lifestyle_videographer', 'editor.video_editor', 'editor.reels_and_tiktok_editor', 'editor.youtube_video_editor', 'editor.commercial_and_ads_editor', 'editor.wedding_and_event_editor', 'editor.film_and_documentary_editor', 'editor.music_video_editor', 'editor.corporate_video_editor', 'editor.colorist_color_grading', 'editor.sound_editor_and_audio_mixer', 'editor.vfx_and_compositing_editor', 'editor.trailer_and_promo_editor', 'editor.gaming_and_highlight_editor', 'editor.podcast_video_editor', 'editor.green_screen_and_rotoscoping_specialist', 'designer.graphic_designer', 'designer.brand_identity_and_logo_designer', 'designer.social_media_designer', 'designer.ui_ux_designer', 'designer.web_designer', 'designer.packaging_designer', 'designer.print_and_editorial_designer', 'designer.poster_and_flyer_designer', 'designer.typography_and_lettering_artist', 'designer.illustrator', 'designer.digital_artist_and_concept_artist', 'designer.3d_designer_and_modeler', 'designer.photo_manipulation_and_retouching_artist', 'designer.presentation_and_pitch_deck_designer', 'designer.merch_and_apparel_designer', 'designer.thumbnail_designer', 'designer.infographic_designer', 'designer.environmental_and_signage_designer', 'filmmaker.film_director', 'filmmaker.assistant_director_1st_ad_2nd_ad', 'filmmaker.director_of_photography_dp_cinematographer', 'filmmaker.camera_operator', 'filmmaker.focus_puller_1st_assistant_camera', 'filmmaker.screenwriter_and_scriptwriter', 'filmmaker.film_producer', 'filmmaker.line_producer_and_production_manager', 'filmmaker.production_designer_and_art_director', 'filmmaker.set_designer_and_prop_master', 'filmmaker.wardrobe_stylist_and_costume_designer', 'filmmaker.makeup_and_sfx_makeup_artist', 'filmmaker.gaffer_and_lighting_technician', 'filmmaker.key_grip_and_dolly_grip', 'filmmaker.production_sound_mixer_and_boom_operator', 'filmmaker.casting_director', 'filmmaker.location_manager_and_location_scout', 'filmmaker.storyboard_artist', 'filmmaker.script_supervisor', 'filmmaker.stunt_coordinator', 'drone.drone_pilot_and_operator', 'drone.fpv_drone_pilot', 'drone.aerial_cinematographer', 'drone.aerial_photographer', 'drone.commercial_drone_videographer', 'drone.real_estate_drone_operator', 'drone.event_and_wedding_drone_operator', 'drone.action_and_sports_drone_pilot', 'drone.cinewhoop_and_indoor_drone_pilot', 'drone.thermal_and_inspection_drone_operator', 'drone.mapping_and_surveying_drone_specialist', 'drone.drone_camera_operator_dual_operator_setup', 'drone.aerial_post_production_and_stabilization_special', 'content_creator.content_creator', 'content_creator.social_media_manager', 'content_creator.social_media_strategist', 'content_creator.content_strategist', 'content_creator.copywriter', 'content_creator.scriptwriter_reels_tiktok_and_youtube', 'content_creator.ugc_creator_user_generated_content', 'content_creator.brand_ambassador_and_on_camera_presenter', 'content_creator.voiceover_artist', 'content_creator.podcast_producer_and_host', 'content_creator.youtube_channel_manager_and_strategist', 'content_creator.influencer_and_talent_manager', 'content_creator.community_manager', 'content_creator.creative_director_social_and_digital', 'content_creator.content_marketing_specialist', 'content_creator.trend_researcher_and_viral_content_specialist', 'content_creator.blog_and_article_writer', 'content_creator.newsletter_and_email_copywriter', 'motion.motion_designer_and_motion_graphics_artist', 'motion.2d_animator', 'motion.3d_animator', 'motion.3d_motion_designer', 'motion.kinetic_typography_artist', 'motion.title_sequence_and_intro_designer', 'motion.logo_animator', 'motion.explainer_video_animator', 'motion.ui_ux_motion_designer_micro_interactions', 'motion.character_animator_and_rigger', 'motion.broadcast_and_tv_graphics_designer', 'motion.vfx_and_motion_tracking_artist', 'motion.social_media_motion_graphics_artist', 'motion.infographic_and_data_visualization_animator', 'motion.whiteboard_animator', 'motion.projection_mapping_and_stage_visuals_artist', 'public_relations.public_relations_specialist', 'public_relations.pr_manager_and_account_director', 'public_relations.media_relations_specialist', 'public_relations.press_release_writer', 'public_relations.brand_communications_manager', 'public_relations.crisis_communications_specialist', 'public_relations.talent_and_celebrity_publicist', 'public_relations.influencer_relations_and_seeding_specialist', 'public_relations.event_pr_and_launch_coordinator', 'public_relations.corporate_communications_specialist', 'public_relations.sponsorship_and_partnerships_manager', 'public_relations.spokesperson_and_media_trainer', 'public_relations.reputation_management_specialist', 'public_relations.community_and_stakeholder_relations_officer', 'public_relations.digital_pr_and_outreach_specialist', 'marketing.digital_marketing_specialist', 'marketing.marketing_manager_and_strategist', 'marketing.performance_marketing_specialist', 'marketing.media_buyer_meta_google_and_tiktok_ads', 'marketing.seo_specialist_search_engine_optimization', 'marketing.sem_and_ppc_specialist_paid_search', 'marketing.growth_hacker_and_growth_marketer', 'marketing.brand_manager_and_brand_strategist', 'marketing.email_marketing_and_crm_specialist', 'marketing.affiliate_marketing_manager', 'marketing.influencer_marketing_specialist', 'marketing.market_research_and_consumer_insights_analyst', 'marketing.e_commerce_marketing_specialist', 'marketing.product_marketing_manager_pmm', 'marketing.conversion_rate_optimization_cro_specialist', 'marketing.campaign_manager', 'marketing.marketing_data_and_analytics_specialist', 'marketing.experiential_and_event_marketing_coordinator', 'journalism.journalist_and_reporter', 'journalism.broadcast_journalist_tv_and_radio', 'journalism.news_anchor_and_presenter', 'journalism.field_reporter_and_correspondent', 'journalism.investigative_journalist', 'journalism.photojournalist', 'journalism.video_journalist_vj_and_multimedia_journalist_mm', 'journalism.news_producer_and_field_producer', 'journalism.news_editor_and_managing_editor', 'journalism.assignment_editor', 'journalism.news_writer_and_broadcast_scriptwriter', 'journalism.feature_writer_and_columnist', 'journalism.political_and_current_affairs_journalist', 'journalism.business_and_financial_journalist', 'journalism.sports_journalist_and_commentator', 'journalism.entertainment_and_culture_journalist', 'journalism.tech_and_science_journalist', 'journalism.fact_checker_and_news_researcher', 'journalism.digital_and_social_news_editor', 'journalism.documentary_and_news_segment_producer', 'advertising.advertising_specialist_and_ad_strategist', 'advertising.creative_ad_director', 'advertising.creative_ad_specialist', 'advertising.media_buyer_meta_google_and_tiktok_ads', 'advertising.performance_ad_specialist', 'advertising.paid_search_specialist_ppc_and_sem', 'advertising.display_and_programmatic_ad_specialist', 'advertising.out_of_home_ooh_and_billboard_ad_specialist', 'advertising.tv_and_radio_commercial_producer', 'advertising.ad_copywriter_and_scriptwriter', 'advertising.campaign_manager', 'advertising.ad_account_executive', 'advertising.sponsorship_and_brand_integration_specialist', 'advertising.native_advertising_specialist', 'advertising.ad_analytics_and_attribution_specialist', 'interior_design.interior_designer', 'interior_design.interior_architect', 'interior_design.residential_interior_designer', 'interior_design.commercial_and_office_interior_designer', 'interior_design.hospitality_and_restaurant_interior_designer', 'interior_design.retail_and_storefront_designer', 'interior_design.3d_interior_visualizer_and_rendering_artist', 'interior_design.space_planner', 'interior_design.furniture_and_custom_millwork_designer', 'interior_design.lighting_designer_interior_and_architectural', 'interior_design.kitchen_and_bath_designer', 'interior_design.set_and_stage_interior_designer', 'interior_design.exhibition_and_trade_show_booth_designer', 'interior_design.color_and_materials_consultant_ffande_specialist', 'interior_design.interior_stylist_and_decorator', 'interior_design.sustainable_and_biophilic_design_specialist', 'interior_design.cad_and_bim_drafter_autocad_and_revit', 'interior_design.renovation_and_fit_out_project_coordinator', 'ai_creator.ai_artist_and_generative_art_creator', 'ai_creator.ai_video_generator_and_filmmaker', 'ai_creator.ai_image_and_concept_art_creator', 'ai_creator.ai_prompt_engineer_visual_and_media', 'ai_creator.ai_commercial_and_ad_creator', 'ai_creator.ai_fashion_and_editorial_creator', 'ai_creator.ai_product_photography_and_mockup_creator', 'ai_creator.ai_avatar_and_virtual_influencer_creator', 'ai_creator.ai_voiceover_and_voice_cloning_specialist', 'ai_creator.ai_music_and_soundscape_producer', 'ai_creator.ai_lip_sync_and_dubbing_specialist', 'ai_creator.ai_upscaling_restoration_and_enhancement_special', 'ai_creator.ai_3d_and_texture_generation_artist', 'ai_creator.ai_storyboard_and_pre_visualization_artist', 'ai_creator.ai_motion_and_animation_creator', 'ai_creator.ai_workflow_and_comfyui_specialist', 'ai_creator.ai_content_strategist_and_creative_director');


-- ===== Demo creatives get specialties (only the @demo.creativehub.app accounts) =====
insert into public.creative_specialties (creative_id, specialty_id)
select u.id, v.spec
from (values
  ('creative1@demo.creativehub.app', 'photographer.event_photographer'),
  ('creative1@demo.creativehub.app', 'photographer.portrait_photographer'),
  ('creative2@demo.creativehub.app', 'videographer.wedding_videographer'),
  ('creative2@demo.creativehub.app', 'videographer.event_videographer'),
  ('creative2@demo.creativehub.app', 'photographer.event_photographer'),
  ('creative3@demo.creativehub.app', 'drone.drone_pilot_and_operator'),
  ('creative3@demo.creativehub.app', 'drone.aerial_cinematographer'),
  ('creative3@demo.creativehub.app', 'drone.real_estate_drone_operator'),
  ('creative4@demo.creativehub.app', 'designer.brand_identity_and_logo_designer'),
  ('creative4@demo.creativehub.app', 'designer.graphic_designer'),
  ('creative4@demo.creativehub.app', 'designer.packaging_designer'),
  ('creative5@demo.creativehub.app', 'editor.video_editor'),
  ('creative5@demo.creativehub.app', 'editor.reels_and_tiktok_editor'),
  ('creative5@demo.creativehub.app', 'editor.wedding_and_event_editor'),
  ('creative6@demo.creativehub.app', 'content_creator.content_creator'),
  ('creative6@demo.creativehub.app', 'content_creator.ugc_creator_user_generated_content'),
  ('creative7@demo.creativehub.app', 'filmmaker.film_director'),
  ('creative7@demo.creativehub.app', 'videographer.music_video_videographer'),
  ('creative7@demo.creativehub.app', 'videographer.commercial_videographer'),
  ('creative8@demo.creativehub.app', 'photographer.portrait_photographer'),
  ('creative8@demo.creativehub.app', 'photographer.event_photographer'),
  ('creative9@demo.creativehub.app', 'motion.motion_designer_and_motion_graphics_artist'),
  ('creative9@demo.creativehub.app', 'motion.2d_animator'),
  ('creative9@demo.creativehub.app', 'motion.logo_animator'),
  ('creative10@demo.creativehub.app', 'videographer.event_videographer'),
  ('creative10@demo.creativehub.app', 'videographer.live_event_videographer'),
  ('creative11@demo.creativehub.app', 'photographer.product_photographer'),
  ('creative11@demo.creativehub.app', 'photographer.food_photographer'),
  ('creative11@demo.creativehub.app', 'content_creator.content_creator'),
  ('creative12@demo.creativehub.app', 'designer.social_media_designer'),
  ('creative12@demo.creativehub.app', 'editor.reels_and_tiktok_editor')
) as v(email, spec)
join auth.users u on lower(u.email) = v.email
join public.specialties s on s.id = v.spec
where exists (select 1 from public.creative_categories cc where cc.creative_id = u.id and cc.category_id = s.category_id)
on conflict do nothing;

-- ===== Tell the Supabase CLI these migrations are done =====
insert into supabase_migrations.schema_migrations (version, name)
values ('20261212000100', 'specialties'), ('20261212000200', 'specialties_data')
on conflict (version) do nothing;

commit;

select (select count(*) from public.categories) as categories,
       (select count(*) from public.specialties) as specialties,
       (select count(*) from public.creative_specialties) as creative_specialties;
