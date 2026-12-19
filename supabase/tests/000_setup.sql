-- Test helpers, created once per database (files run alphabetically, so this runs first).
-- Lives in a `tests` schema that only exists in test databases.
create extension if not exists pgtap with schema extensions;
create schema if not exists tests;
grant usage on schema tests to anon, authenticated, app_writer;

-- Create an auth user named `name` (email name@test.local); the trigger creates its profile.
create or replace function tests.create_user(name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data)
  values (uid, name || '@test.local', 'authenticated', 'authenticated', '{}', '{}');
  return uid;
end;
$$;

create or replace function tests.uid(name text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where email = name || '@test.local';
$$;

-- Create a user who has finished onboarding.
create or replace function tests.create_member(name text, is_private boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := tests.create_user(name);
begin
  update public.profiles
  set username = name, is_private = create_member.is_private, age_confirmed_at = now()
  where id = uid;
  return uid;
end;
$$;

-- Switch the current transaction to act as a user through a given role.
create or replace function tests.act_as(name text, as_role text default 'authenticated') returns void
language plpgsql set search_path = '' as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', tests.uid(name), 'role', 'authenticated')::text, true);
  perform set_config('role', as_role, true);
end;
$$;

create or replace function tests.act_as_anon() returns void
language plpgsql set search_path = '' as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
end;
$$;

create or replace function tests.act_as_postgres() returns void
language plpgsql set search_path = '' as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end;
$$;

grant execute on all functions in schema tests to anon, authenticated, app_writer;

begin;
select plan(1);
select ok(true, 'test helpers installed');
select * from finish();
commit;
