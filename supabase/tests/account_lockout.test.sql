-- Deleted accounts lose their login and free their email; banned ones are locked; reactivation unlocks.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); adm uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (a, 'gone@test.local', '{"role":"client","full_name":"Gone"}'),
    (b, 'bad@test.local', '{"role":"client","full_name":"Bad"}'),
    (adm, 'adm@test.local', '{"role":"client","full_name":"Adm"}');
  update public.profiles set is_admin = true where id = adm;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.delete_my_account();
  assert (select status from public.profiles where id = a) = 'deleted', 'profile marked deleted';
  assert (select banned_until from auth.users where id = a) = 'infinity', 'deleted login banned';
  assert (select email from auth.users where id = a) like 'deleted-%@deleted.invalid', 'email freed';
  assert not exists (select 1 from auth.users where email = 'gone@test.local'), 'old email reusable';

  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.set_user_status(b, 'banned', 'test');
  assert (select banned_until from auth.users where id = b) = 'infinity', 'banned login locked';
  assert (select email from auth.users where id = b) = 'bad@test.local', 'banned keeps email';
  perform public.set_user_status(b, 'active', 'test');
  assert (select banned_until from auth.users where id = b) is null, 'reactivated login unlocked';
  perform public.set_user_status(a, 'active', 'test');
  assert (select status from public.profiles where id = a) = 'deleted', 'deleted account cannot be reactivated';
  raise notice 'account lockout: all checks passed';
  perform set_config('request.jwt.claims', '', true);
end $$;
