-- Only the API reads or writes data, with the service key. The anon key and users' tokens get nothing.
-- Deploy the backend that signs users in on a separate client first, or its queries lose access.
-- Run in the Supabase dashboard SQL editor.

begin;

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as signature
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.signature);
    execute format('grant execute on function %s to service_role', f.signature);
  end loop;
end;
$$;

-- These let anyone holding the anon key upload, overwrite and delete covers and audio.
-- Public files keep opening by their public URL without a policy.
-- Dropped by what they cover, not by name: the live names differ from the ones in the repo.
do $$
declare
  r record;
begin
  for r in
    select policyname from pg_policies
     where schemaname = 'storage' and tablename = 'objects'
       and concat_ws(' ', qual, with_check) like '%readai-%'
  loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end;
$$;

commit;
