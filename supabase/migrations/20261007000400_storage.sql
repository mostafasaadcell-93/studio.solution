-- Storage buckets and policies (DATABASE.md "Storage buckets").

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('portfolio', 'portfolio', true, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('verification', 'verification', false, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('chat', 'chat', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- avatars/{user_id}/...  and  portfolio/{user_id}/...  : public read, owner write
create policy "public read avatars and portfolio" on storage.objects for select
  using (bucket_id in ('avatars', 'portfolio'));
create policy "owner writes avatars and portfolio" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'portfolio') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner updates avatars and portfolio" on storage.objects for update to authenticated
  using (bucket_id in ('avatars', 'portfolio') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner deletes avatars and portfolio" on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'portfolio') and (storage.foldername(name))[1] = auth.uid()::text);

-- verification/{user_id}/... : private, owner insert, owner + admin read
create policy "owner uploads verification" on storage.objects for insert to authenticated
  with check (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner or admin reads verification" on storage.objects for select to authenticated
  using (bucket_id = 'verification' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "owner deletes verification" on storage.objects for delete to authenticated
  using (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text);

-- chat/{booking_id}/... : the two parties of an unlocked booking
create or replace function public.is_chat_party(p_booking text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return exists (select 1 from public.bookings b
    where b.id::text = p_booking and b.contact_unlocked_at is not null
      and auth.uid() in (b.client_id, b.creative_id));
end $$;

create policy "chat parties read" on storage.objects for select to authenticated
  using (bucket_id = 'chat' and (public.is_chat_party((storage.foldername(name))[1]) or public.is_admin()));
create policy "chat parties upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and public.is_chat_party((storage.foldername(name))[1]));
