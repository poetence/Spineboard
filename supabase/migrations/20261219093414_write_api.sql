-- Write API, called by Edge Functions as app_writer with the caller's JWT claims set.
-- Input shape and limits are validated with Zod in the Edge Function first; these functions
-- re-check the rules that need the database (uniqueness, reserved names, rate rules), and RLS
-- plus CHECK constraints are the final backstop.

-- Partial profile update. Keys absent from `patch` are left alone; JSON null clears a nullable
-- field. Supported keys: username, display_name, bio, avatar_path, is_private, locale,
-- confirm_age (true only; it can't be revoked).
create function api.update_profile(patch jsonb) returns public.profiles
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := private.uid();
  cur public.profiles;
  result public.profiles;
  new_username text;
  username_changes boolean := false;
begin
  if uid is null then
    perform private.raise_app_error('unauthenticated');
  end if;
  if jsonb_typeof(patch) is distinct from 'object' then
    perform private.raise_app_error('invalid_input', 'patch must be an object');
  end if;
  if exists (
    select 1 from jsonb_object_keys(patch) k
    where k not in ('username', 'display_name', 'bio', 'avatar_path', 'is_private', 'locale', 'confirm_age')
  ) then
    perform private.raise_app_error('invalid_input', 'unknown field');
  end if;

  select * into cur from public.profiles where id = uid for update;
  if not found then
    perform private.raise_app_error('profile_not_found');
  end if;

  if patch ? 'username' then
    new_username := lower(patch ->> 'username');
    if new_username is null then
      perform private.raise_app_error('invalid_input', 'username cannot be cleared');
    end if;
    username_changes := new_username is distinct from cur.username;
  end if;

  if username_changes then
    if exists (select 1 from private.reserved_usernames r where r.username = new_username) then
      perform private.raise_app_error('username_reserved');
    end if;
    -- The first username (onboarding) is free; after that, one change per 30 days.
    if cur.username is not null
       and cur.username_changed_at is not null
       and cur.username_changed_at > now() - interval '30 days' then
      perform private.raise_app_error('username_change_too_soon', cur.username_changed_at::text);
    end if;
  end if;

  begin
    update public.profiles p set
      username = case when username_changes then new_username else p.username end,
      username_changed_at = case
        when username_changes and cur.username is not null then now()
        else p.username_changed_at
      end,
      display_name = case when patch ? 'display_name' then nullif(btrim(patch ->> 'display_name'), '') else p.display_name end,
      bio = case when patch ? 'bio' then nullif(btrim(patch ->> 'bio'), '') else p.bio end,
      avatar_path = case when patch ? 'avatar_path' then patch ->> 'avatar_path' else p.avatar_path end,
      is_private = case when patch ? 'is_private' then (patch ->> 'is_private')::boolean else p.is_private end,
      locale = case when patch ? 'locale' then patch ->> 'locale' else p.locale end,
      age_confirmed_at = case
        when (patch ->> 'confirm_age')::boolean is true then coalesce(p.age_confirmed_at, now())
        else p.age_confirmed_at
      end
    where p.id = uid
    returning p.* into result;
  exception
    when unique_violation then
      perform private.raise_app_error('username_taken');
    when check_violation then
      perform private.raise_app_error('invalid_input', sqlerrm);
    when invalid_text_representation then
      perform private.raise_app_error('invalid_input', sqlerrm);
  end;

  if result.id is null then
    perform private.raise_app_error('forbidden');
  end if;
  return result;
end;
$$;

revoke all on function api.update_profile(jsonb) from public;
grant execute on function api.update_profile(jsonb) to app_writer;
