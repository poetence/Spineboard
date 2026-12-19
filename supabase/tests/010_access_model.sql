-- The global access model: RLS everywhere, no client writes, hidden schemas stay hidden.
begin;
select plan(8);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity $$,
  'every public table has RLS enabled'
);

select is_empty(
  $$ select table_name || ':' || grantee || ':' || privilege_type
     from information_schema.role_table_grants
     where table_schema = 'public'
       and grantee in ('anon', 'authenticated')
       and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE') $$,
  'clients have no write grants on public tables'
);

select is_empty(
  $$ select table_name || ':' || grantee from information_schema.column_privileges
     where table_schema = 'public' and grantee in ('anon', 'authenticated')
       and privilege_type in ('INSERT', 'UPDATE') $$,
  'clients have no column-level write grants either'
);

select ok(
  not has_schema_privilege('authenticated', 'api', 'usage')
  and not has_schema_privilege('anon', 'api', 'usage'),
  'clients cannot reach the api schema'
);

select ok(
  not has_function_privilege('authenticated', 'api.update_profile(jsonb)', 'execute'),
  'clients cannot execute write functions'
);

select ok(
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
  ),
  'no SECURITY DEFINER functions are exposed in public'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'
       and not has_table_privilege('anon', c.oid, 'select') $$,
  'anon can SELECT every public table (RLS decides which rows)'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'
       and not has_table_privilege('authenticated', c.oid, 'select') $$,
  'authenticated can SELECT every public table (RLS decides which rows)'
);

select * from finish();
rollback;
