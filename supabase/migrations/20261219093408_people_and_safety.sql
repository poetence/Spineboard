-- People and safety: profiles, follows (with private accounts), blocks, mutes, reports.

create type public.follow_status as enum ('pending', 'accepted');
create type public.report_target as enum ('profile', 'read', 'comment', 'list');
create type public.report_reason as enum (
  'spam', 'harassment', 'hate', 'sexual_content', 'spoilers', 'impersonation', 'self_harm', 'other'
);
create type public.report_status as enum ('open', 'actioned', 'dismissed');

-- ---------------------------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Null until onboarding. Lowercase only, so a plain unique index is case-insensitive.
  username text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  username_changed_at timestamptz,
  display_name text check (char_length(display_name) between 1 and 50),
  bio text check (char_length(bio) <= 300),
  avatar_path text check (char_length(avatar_path) <= 300),
  is_private boolean not null default false,
  -- We don't store birthdates; we record that the user confirmed they are 13 or older.
  age_confirmed_at timestamptz,
  locale text check (char_length(locale) <= 35),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_username_trgm on public.profiles using gin (username extensions.gin_trgm_ops);

create trigger set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- Words nobody can claim as a username.
create table private.reserved_usernames (
  username text primary key
);
insert into private.reserved_usernames (username) values
  ('admin'), ('administrator'), ('api'), ('app'), ('auth'), ('book'), ('books'), ('community'),
  ('contact'), ('explore'), ('feed'), ('help'), ('home'), ('login'), ('logout'), ('me'),
  ('moderator'), ('mod'), ('news'), ('null'), ('official'), ('privacy'), ('profile'), ('rank'),
  ('ranked'), ('rankings'), ('root'), ('search'), ('security'), ('settings'), ('shelf'),
  ('shelves'), ('signin'), ('signup'), ('spineboard'), ('staff'), ('support'), ('system'),
  ('team'), ('terms'), ('undefined'), ('user'), ('users'), ('www');

-- Every auth user gets a profile row.
create function private.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------------------------
-- Follows, blocks, mutes
-- ---------------------------------------------------------------------------------------------

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  status public.follow_status not null default 'pending',
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee on public.follows (followee_id, status);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked on public.blocks (blocked_id);

create table public.mutes (
  muter_id uuid not null references public.profiles (id) on delete cascade,
  muted_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id),
  check (muter_id <> muted_id)
);

-- ---------------------------------------------------------------------------------------------
-- Visibility helpers. In `private`, so PostgREST can't expose them as RPCs (which would let
-- anyone probe who has blocked whom). SECURITY DEFINER so they can read blocks/follows
-- regardless of the caller's own RLS view of those tables.
-- ---------------------------------------------------------------------------------------------

create function private.is_blocked_between(a uuid, b uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select a is not null and b is not null and exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

-- Can the current caller see content (reads, shelves, rankings, feed) owned by `owner`?
-- Yes if it's theirs; otherwise no block either way AND (owner is public OR caller is an
-- accepted follower).
create function private.can_view_user(owner uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when owner = auth.uid() then true
    when private.is_blocked_between(owner, auth.uid()) then false
    when not coalesce((select p.is_private from public.profiles p where p.id = owner), true) then true
    else exists (
      select 1 from public.follows f
      where f.follower_id = auth.uid() and f.followee_id = owner and f.status = 'accepted'
    )
  end;
$$;

revoke all on function private.is_blocked_between(uuid, uuid) from public;
revoke all on function private.can_view_user(uuid) from public;
grant execute on function private.is_blocked_between(uuid, uuid) to anon, authenticated, app_writer;
grant execute on function private.can_view_user(uuid) to anon, authenticated, app_writer;

-- New follows: no following across a block; private accounts get a request, public accounts an
-- immediate follow. Clients can't choose the status themselves.
create function private.before_follow_insert() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_blocked_between(new.follower_id, new.followee_id) then
    perform private.raise_app_error('blocked');
  end if;
  new.status := case
    when (select p.is_private from public.profiles p where p.id = new.followee_id) then 'pending'
    else 'accepted'
  end::public.follow_status;
  return new;
end;
$$;
create trigger before_follow_insert before insert on public.follows
  for each row execute function private.before_follow_insert();

-- Blocking removes follows in both directions.
create function private.after_block_insert() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and followee_id = new.blocked_id)
     or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return new;
end;
$$;
create trigger after_block_insert after insert on public.blocks
  for each row execute function private.after_block_insert();

-- Going public accepts every pending request.
create function private.after_profile_privacy_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_private and not new.is_private then
    update public.follows set status = 'accepted'
    where followee_id = new.id and status = 'pending';
  end if;
  return new;
end;
$$;
create trigger after_profile_privacy_change after update of is_private on public.profiles
  for each row execute function private.after_profile_privacy_change();

-- ---------------------------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------------------------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type public.report_target not null,
  target_id uuid not null,
  reason public.report_reason not null,
  details text check (char_length(details) <= 1000),
  status public.report_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One open report per reporter per target.
create unique index reports_one_open on public.reports (reporter_id, target_type, target_id)
  where status = 'open';
create index reports_open on public.reports (created_at) where status = 'open';
create trigger set_updated_at before update on public.reports
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.mutes enable row level security;
alter table public.reports enable row level security;
alter table private.reserved_usernames enable row level security;

-- Profiles: basic profile visible to everyone except across a block. Profiles that haven't
-- finished onboarding are visible only to their owner.
create policy "profiles are visible unless blocked" on public.profiles
  for select to anon, authenticated, app_writer
  using (
    id = (select auth.uid())
    or (username is not null and not private.is_blocked_between(id, (select auth.uid())))
  );
create policy "users update their own profile" on public.profiles
  for update to app_writer
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Follows: parties see their own rows; accepted follows are visible when both people are.
create policy "follows are visible to parties and viewers" on public.follows
  for select to anon, authenticated, app_writer
  using (
    follower_id = (select auth.uid())
    or followee_id = (select auth.uid())
    or (status = 'accepted' and private.can_view_user(follower_id) and private.can_view_user(followee_id))
  );
create policy "users follow as themselves" on public.follows
  for insert to app_writer
  with check (follower_id = (select auth.uid()));
create policy "followees accept requests" on public.follows
  for update to app_writer
  using (followee_id = (select auth.uid()))
  with check (followee_id = (select auth.uid()) and status = 'accepted');
create policy "either party can end a follow" on public.follows
  for delete to app_writer
  using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));

-- Blocks and mutes: private to the person who made them.
create policy "users see their own blocks" on public.blocks
  for select to authenticated, app_writer using (blocker_id = (select auth.uid()));
create policy "users block as themselves" on public.blocks
  for insert to app_writer with check (blocker_id = (select auth.uid()));
create policy "users unblock as themselves" on public.blocks
  for delete to app_writer using (blocker_id = (select auth.uid()));

create policy "users see their own mutes" on public.mutes
  for select to authenticated, app_writer using (muter_id = (select auth.uid()));
create policy "users mute as themselves" on public.mutes
  for insert to app_writer with check (muter_id = (select auth.uid()));
create policy "users unmute as themselves" on public.mutes
  for delete to app_writer using (muter_id = (select auth.uid()));

-- Reports: reporters see and file their own. Moderation happens with the service role.
create policy "reporters see their own reports" on public.reports
  for select to authenticated, app_writer using (reporter_id = (select auth.uid()));
create policy "users report as themselves" on public.reports
  for insert to app_writer with check (reporter_id = (select auth.uid()) and status = 'open');

-- Grants: clients read only; app_writer gets exactly the writes its policies allow.
revoke insert, update, delete, truncate on
  public.profiles, public.follows, public.blocks, public.mutes, public.reports
  from anon, authenticated;
grant select on public.profiles, public.follows, public.blocks, public.mutes, public.reports to app_writer;
grant update (username, username_changed_at, display_name, bio, avatar_path, is_private, age_confirmed_at, locale)
  on public.profiles to app_writer;
grant insert, delete on public.follows, public.blocks, public.mutes to app_writer;
grant update (status) on public.follows to app_writer;
grant insert (reporter_id, target_type, target_id, reason, details) on public.reports to app_writer;
grant select on private.reserved_usernames to app_writer;
create policy "reserved usernames are readable by writers" on private.reserved_usernames
  for select to app_writer using (true);
