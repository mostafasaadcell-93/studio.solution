-- A new chat message notifies the other party (push + in-app list), at most once per 10 minutes per chat
-- so a burst of messages doesn't spam their phone.
create or replace function public.notify_new_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_to uuid;
begin
  if new.sender_id is null then return null; end if;
  select * into b from public.bookings where id = new.booking_id;
  v_to := case when new.sender_id = b.client_id then b.creative_id else b.client_id end;
  if exists (select 1 from public.notifications where user_id = v_to and type = 'new_message'
             and data ->> 'route' = '/chat/' || b.id and created_at > now() - interval '10 minutes') then
    return null;
  end if;
  perform public.notify(v_to, 'new_message',
    jsonb_build_object('name', (select display_name from public.public_profiles where id = new.sender_id), 'code', b.code),
    jsonb_build_object('route', '/chat/' || b.id));
  return null;
end $$;

create trigger messages_notify after insert on public.messages
  for each row execute function public.notify_new_message();

revoke all on function public.notify_new_message() from public, anon, authenticated;
