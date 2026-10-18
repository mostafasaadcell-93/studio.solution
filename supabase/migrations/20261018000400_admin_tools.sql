-- Admin adds a strike by hand (e.g. creative no-show after a dispute). 3 strikes still suspend.
create or replace function public.admin_add_strike(p_user uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_strikes int;
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  if coalesce(trim(p_note), '') = '' then perform public.fail('NOTE_REQUIRED'); end if;
  if p_user = auth.uid() then perform public.fail('CANNOT_CHANGE_SELF'); end if;
  insert into public.moderation_flags (user_id, source, excerpt, rule, action, reviewed_by, reviewed_at)
  values (p_user, 'admin', left(p_note, 200), 'admin_strike', 'strike', auth.uid(), now());
  update public.profiles set strikes = strikes + 1 where id = p_user returning strikes into v_strikes;
  if not found then perform public.fail('NOT_FOUND'); end if;
  perform public.notify(p_user, 'strike_added', jsonb_build_object('strikes', v_strikes));
  perform public.apply_strike_suspension(p_user);
  perform public.audit('add_strike', 'profiles', p_user::text, jsonb_build_object('note', p_note));
end $$;
revoke all on function public.admin_add_strike(uuid, text) from public, anon;
grant execute on function public.admin_add_strike(uuid, text) to authenticated;
