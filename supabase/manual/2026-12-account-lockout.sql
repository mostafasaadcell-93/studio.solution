-- Creative Hub: deleted / banned accounts can't sign in anymore (Dec 2026)
-- Paste this whole file into Supabase -> SQL Editor -> New query -> Run. Safe to run twice.
-- It also locks accounts that were already deleted, and frees their email so it can sign up again.

begin;

-- Deleted and banned accounts can no longer sign in.
-- Before this, "Delete account" only blanked the profile; the login itself still worked.
--
-- lock_auth_user: bans the login (banned_until = infinity) and ends its sessions.
--   p_free_email = true (account deletion) also renames the login email, so the
--   person can sign up again with the same address as a brand-new account.
-- unlock_auth_user: lifts the ban (admin reactivation).
-- Both are internal: no grants to app users.

create or replace function public.lock_auth_user(p_user uuid, p_free_email boolean) returns void
language plpgsql security definer set search_path = public, auth as $$
declare v_email text := 'deleted-' || p_user::text || '@deleted.invalid';
begin
  begin
    update auth.users set banned_until = 'infinity' where id = p_user;
    if p_free_email then
      update auth.users set email = v_email, phone = null where id = p_user;
      if to_regclass('auth.identities') is not null then
        execute 'update auth.identities set identity_data = identity_data || jsonb_build_object(''email'', $2)
                 where user_id = $1 and provider = ''email''' using p_user, v_email;
      end if;
    end if;
    if to_regclass('auth.sessions') is not null then
      execute 'delete from auth.sessions where user_id = $1' using p_user;
    end if;
    if to_regclass('auth.refresh_tokens') is not null then
      execute 'delete from auth.refresh_tokens where user_id = $1::text' using p_user;
    end if;
  exception when insufficient_privilege then
    -- Never block the profile change itself; the app also signs these accounts out.
    raise warning 'lock_auth_user: no permission on auth schema';
  end;
end $$;

create or replace function public.unlock_auth_user(p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  begin
    update auth.users set banned_until = null where id = p_user;
  exception when insufficient_privilege then
    raise warning 'unlock_auth_user: no permission on auth schema';
  end;
end $$;

revoke all on function public.lock_auth_user(uuid, boolean), public.unlock_auth_user(uuid) from public, anon, authenticated;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then perform public.fail('NOT_SIGNED_IN'); end if;
  if exists (select 1 from public.bookings where v_uid in (client_id, creative_id)
             and status in ('awaiting_deposit', 'confirmed', 'paid_in_full', 'awaiting_confirmation', 'disputed')) then
    perform public.fail('ACTIVE_BOOKINGS');
  end if;
  if coalesce((select sum(amount_usd) from public.ledger_entries where user_id = v_uid
               and account in ('creative_available', 'payouts_pending', 'refunds_payable')), 0) <> 0 then
    perform public.fail('MONEY_OWED');
  end if;
  update public.quote_requests set status = 'cancelled' where v_uid in (client_id, creative_id) and status in ('pending', 'quoted');
  update public.quotes set status = 'withdrawn' where v_uid in (client_id, creative_id) and status = 'sent';
  update public.creative_profiles set accepting_requests = false, headline = '', bio = '' where user_id = v_uid;
  delete from public.portfolio_items where creative_id = v_uid;
  delete from public.push_tokens where user_id = v_uid;
  delete from public.favorites where client_id = v_uid;
  update public.private_contacts set phone_e164 = null, whish_phone_e164 = null where user_id = v_uid;
  update public.profiles set status = 'deleted', full_name = 'Deleted user', avatar_path = null where id = v_uid;
  perform public.lock_auth_user(v_uid, true);
  perform public.audit('delete_account', 'profiles', v_uid::text);
end $$;

create or replace function public.set_user_status(p_user uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  if p_status not in ('active', 'suspended', 'banned') then perform public.fail('INVALID_STATUS'); end if;
  if p_user = auth.uid() then perform public.fail('CANNOT_CHANGE_SELF'); end if;
  if not exists (select 1 from public.profiles where id = p_user and status <> 'deleted') then return; end if;
  update public.profiles set status = p_status where id = p_user;
  if p_status = 'banned' then perform public.lock_auth_user(p_user, false);
  else perform public.unlock_auth_user(p_user);
  end if;
  perform public.notify(p_user, case p_status when 'active' then 'account_reactivated' else 'account_suspended' end);
  perform public.audit('set_user_status', 'profiles', p_user::text, jsonb_build_object('status', p_status, 'note', p_note));
end $$;

-- Accounts deleted or banned before this fix.
do $$
declare r record;
begin
  for r in select id, status from public.profiles where status in ('deleted', 'banned') loop
    perform public.lock_auth_user(r.id, r.status = 'deleted');
  end loop;
end $$;


insert into supabase_migrations.schema_migrations (version, name)
values ('20261213000100', 'account_lockout')
on conflict (version) do nothing;

commit;

select count(*) filter (where p.status = 'deleted') as deleted_accounts_locked,
       count(*) filter (where p.status = 'banned') as banned_accounts_locked
from public.profiles p join auth.users u on u.id = p.id
where u.banned_until = 'infinity';
