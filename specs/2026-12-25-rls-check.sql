-- Read-only: what the public anon key and a signed-in user's token can do. Paste into the Supabase SQL Editor.
select '1 table' as section, c.relname::text as object,
       case when c.relkind = 'r' then 'rls=' || c.relrowsecurity else 'view' end as detail,
       concat_ws(' | ',
         'anon: ' || nullif(concat_ws(',',
           case when has_table_privilege('anon', c.oid, 'select') then 'select' end,
           case when has_any_column_privilege('anon', c.oid, 'insert') then 'insert' end,
           case when has_any_column_privilege('anon', c.oid, 'update') then 'update' end,
           case when has_table_privilege('anon', c.oid, 'delete') then 'delete' end), ''),
         'authenticated: ' || nullif(concat_ws(',',
           case when has_table_privilege('authenticated', c.oid, 'select') then 'select' end,
           case when has_any_column_privilege('authenticated', c.oid, 'insert') then 'insert' end,
           case when has_any_column_privilege('authenticated', c.oid, 'update') then 'update' end,
           case when has_table_privilege('authenticated', c.oid, 'delete') then 'delete' end), '')) as extra
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
union all
select '2 policy', schemaname || '.' || tablename,
       cmd || ' to ' || array_to_string(roles, ',') || ' "' || policyname || '"',
       concat_ws(' | ', 'using: ' || qual, 'check: ' || with_check)
  from pg_policies
 where schemaname in ('public', 'storage')
union all
select '3 function', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
       case when p.prosecdef then 'security definer' else 'invoker' end,
       'anon=' || has_function_privilege('anon', p.oid, 'execute')
         || ' authenticated=' || has_function_privilege('authenticated', p.oid, 'execute')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
union all
select '4 bucket', id, 'public=' || public, null
  from storage.buckets
order by 1, 2, 3;
