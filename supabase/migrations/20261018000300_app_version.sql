-- Force-update switch: phones running an app version below min_app_version see an
-- "Update required" screen (use it when a release changes how money or bookings work).
insert into public.platform_settings (key, value) values
  ('min_app_version', '"1.0.0"'),
  ('store_url_ios', '""'),
  ('store_url_android', '""')
on conflict (key) do nothing;

-- Readable before sign-in (the check runs on app start). Exposes only these three values.
create or replace function public.app_config() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'min_app_version', (select value #>> '{}' from public.platform_settings where key = 'min_app_version'),
    'store_url_ios', (select value #>> '{}' from public.platform_settings where key = 'store_url_ios'),
    'store_url_android', (select value #>> '{}' from public.platform_settings where key = 'store_url_android'))
$$;
revoke all on function public.app_config() from public;
grant execute on function public.app_config() to anon, authenticated;

-- update_setting: same rules as before + validation for the new text settings.
create or replace function public.update_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v numeric; s text := p_value #>> '{}';
begin
  if not public.is_admin() then perform public.fail('ADMINS_ONLY'); end if;
  if not exists (select 1 from public.platform_settings where key = p_key) then perform public.fail('UNKNOWN_SETTING'); end if;
  if p_key in ('commission_rate', 'repeat_commission_rate', 'deposit_rate', 'cancel_fee_rate') then
    v := s::numeric;
    if v < 0 or v > 0.5 then perform public.fail('INVALID_VALUE'); end if;
  elsif p_key = 'payment_provider' then
    if s not in ('mock', 'whish') then perform public.fail('INVALID_VALUE'); end if;
  elsif p_key = 'allow_mock_payments' then
    if s not in ('true', 'false') then perform public.fail('INVALID_VALUE'); end if;
  elsif p_key = 'min_app_version' then
    if s !~ '^\d{1,3}\.\d{1,3}\.\d{1,3}$' then perform public.fail('INVALID_VALUE'); end if;
  elsif p_key in ('store_url_ios', 'store_url_android') then
    if s <> '' and s !~ '^https://' then perform public.fail('INVALID_VALUE'); end if;
  else
    v := s::numeric;
    if v < 0 or v > 10000 then perform public.fail('INVALID_VALUE'); end if;
  end if;
  perform public.audit('update_setting', 'platform_settings', p_key,
    jsonb_build_object('from', (select value from public.platform_settings where key = p_key), 'to', p_value));
  update public.platform_settings set value = p_value, updated_at = now(), updated_by = auth.uid() where key = p_key;
end $$;
