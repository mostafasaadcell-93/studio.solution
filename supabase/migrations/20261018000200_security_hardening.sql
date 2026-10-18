-- Fixes found by scripts/security-check.mjs (run it again after any schema change).

-- 1. escrow_held() is an internal helper (admin_booking_money uses it); don't let any
--    signed-in user ask how much money a booking holds.
revoke execute on function public.escrow_held(uuid) from public, anon, authenticated;

-- 2. ID documents of an APPROVED creative are evidence: they can't be deleted by the creative.
--    (Before approval, the creative can replace them freely.) An approved creative can still
--    upload a new ID ("re-verification only if ID changes"): admins get notified to re-check it.
create or replace function public.my_documents_editable() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.creative_profiles where user_id = auth.uid() and verification_status <> 'approved')
$$;
revoke all on function public.my_documents_editable() from public, anon;
grant execute on function public.my_documents_editable() to authenticated;

drop policy if exists "docs delete by owner while not approved" on public.verification_documents;
create policy "docs delete by owner while not approved" on public.verification_documents for delete
  using (creative_id = auth.uid() and public.my_documents_editable());

drop policy if exists "owner deletes verification" on storage.objects;
create policy "owner deletes verification" on storage.objects for delete to authenticated
  using (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text and public.my_documents_editable());

create or replace function public.on_verification_document_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.creative_profiles where user_id = new.creative_id and verification_status = 'approved') then
    perform public.notify_admins('admin_document_changed', '{}'::jsonb,
      jsonb_build_object('route', '/admin/verification/' || new.creative_id));
    perform public.audit('document_changed', 'verification_documents', new.id::text, jsonb_build_object('kind', new.kind));
  end if;
  return new;
end $$;
revoke all on function public.on_verification_document_added() from public, anon, authenticated;
drop trigger if exists verification_document_added on public.verification_documents;
create trigger verification_document_added after insert on public.verification_documents
  for each row execute function public.on_verification_document_added();

-- 3. Lebanon switches between UTC+3 (summer) and UTC+2 (winter). Run the unpaid-balance job
--    hourly: it only cancels bookings whose due date is before *today in Beirut*, so it fires
--    right after midnight Beirut all year (the fixed 21:05 UTC ran at 23:05 in winter, nearly a day late).
do $$
begin
  perform cron.schedule('cancel_unpaid_balances', '5 * * * *', 'select public.job_cancel_unpaid_balances()');
exception when others then
  raise notice 'pg_cron not available (%).', sqlerrm;
end $$;
