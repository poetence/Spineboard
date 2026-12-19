-- Foundations: extensions, schemas, the app_writer role, shared helpers.
--
-- Access model (see docs/PLAN.md §2.4):
--   * Clients (anon, authenticated) can only SELECT from public tables, filtered by RLS.
--   * All writes go through Edge Functions. They validate input with Zod, then open a
--     transaction, `set local role app_writer`, set request.jwt.claims to the verified caller,
--     and call a function in the `api` schema. RLS write policies are granted to app_writer
--     and still check auth.uid(), so a bug in a write function can't touch another user's rows.
--   * The `api` and `private` schemas are not exposed by PostgREST, so clients can't call
--     write functions or helper functions directly.

create extension if not exists pg_trgm with schema extensions;

-- The role Edge Functions assume for user-scoped writes. No login, no RLS bypass.
create role app_writer nologin noinherit nobypassrls;
grant app_writer to postgres;
grant usage on schema public, extensions to app_writer;

create schema api;
create schema private;
revoke all on schema api, private from public;
grant usage on schema api to app_writer;
grant usage on schema private to anon, authenticated, app_writer;

-- Clients never write tables directly. Revoke the Supabase default write grants for anything
-- postgres creates from now on; each migration also revokes explicitly for its own tables.
alter default privileges in schema public
  revoke insert, update, delete, truncate on tables from anon, authenticated;
alter default privileges in schema public
  revoke usage, update on sequences from anon, authenticated;

-- The caller's user id, read from the JWT claims exactly like auth.uid(). app_writer has no
-- usage on the `auth` schema (postgres can't grant it), so write functions use this instead.
-- RLS policies keep using auth.uid(), which doesn't need schema usage at execution time.
create function private.uid() returns uuid
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;
revoke all on function private.uid() from public;
grant execute on function private.uid() to anon, authenticated, app_writer;

-- Keep updated_at honest.
create function private.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Raise an error with a stable, machine-readable code that Edge Functions map to responses.
-- SQLSTATE P0001 + message 'app:<code>'.
create function private.raise_app_error(code text, detail text default null) returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = 'app:' || code, detail = coalesce(detail, '');
end;
$$;
grant execute on function private.raise_app_error(text, text) to app_writer;
