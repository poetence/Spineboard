-- M5: social. Feed events written by triggers, the home feed, profile stats, and the write API
-- for follows, blocks, mutes and reports.

-- ---------------------------------------------------------------------------------------------
-- Feed events. Triggers on the source tables write them (SECURITY DEFINER: app_writer has no
-- grants on feed_events). Visibility is the existing feed_events RLS (actor and subject
-- privacy, blocks). Noise rules:
--   * A shelf event (want_to_read, started_reading) replaces the same event for the same book
--     from the last 24 hours, so flipping a shelf back and forth doesn't flood the feed.
--     Removing the book from your shelves deletes its shelf events.
--   * finished_read comes from reads, never from setting the shelf to read by hand.
--   * reviewed is only for a review added later to a finished read, and not within 24 hours
--     of that read's finished_read event (the card for that event already shows the review).
--     Clearing the review deletes it.
--   * A read edited away from finished loses its finished_read and reviewed events; finishing
--     it again makes one new finished_read, never a second.
--   * A book has at most one ranked event per person: re-ranking replaces it (with the new
--     score snapshot), removing the ranking deletes it.
--   * followed exists while the follow does (accepted only).
-- ---------------------------------------------------------------------------------------------

create function private.feed_after_shelf_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  kind public.feed_event_type;
begin
  -- Taking a book off your shelves retracts what its shelf events said.
  if tg_op = 'DELETE' then
    delete from public.feed_events
    where actor_id = old.user_id and work_id = old.work_id
      and type in ('want_to_read', 'started_reading');
    return old;
  end if;
  if tg_op = 'UPDATE' and old.status = new.status then
    return new;
  end if;
  kind := case new.status
    when 'reading' then 'started_reading'
    when 'want_to_read' then 'want_to_read'
  end;
  if kind is null then
    return new;
  end if;
  delete from public.feed_events
  where actor_id = new.user_id and work_id = new.work_id and type = kind
    and created_at > now() - interval '24 hours';
  insert into public.feed_events (actor_id, type, work_id)
  values (new.user_id, kind, new.work_id);
  return new;
end;
$$;
create trigger feed_after_shelf_change
  after insert or update of status or delete on public.shelf_entries
  for each row execute function private.feed_after_shelf_change();

-- Deleting a read removes its events through the read_id foreign key (on delete cascade).
create function private.feed_after_read_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was_finished boolean := tg_op = 'UPDATE' and old.status = 'finished';
  had_review boolean := tg_op = 'UPDATE' and coalesce(btrim(old.review), '') <> '';
  has_review boolean := coalesce(btrim(new.review), '') <> '';
begin
  -- No longer finished (edited to in progress or DNF): it didn't happen, so retract it.
  if was_finished and new.status <> 'finished' then
    delete from public.feed_events
    where read_id = new.id and type in ('finished_read', 'reviewed');
    return new;
  end if;
  if new.status <> 'finished' then
    return new;
  end if;
  if not was_finished then
    -- At most one finished_read per read, however often its status flips.
    delete from public.feed_events where read_id = new.id and type = 'finished_read';
    insert into public.feed_events (actor_id, type, work_id, read_id)
    values (new.user_id, 'finished_read', new.work_id, new.id);
  elsif had_review and not has_review then
    delete from public.feed_events where read_id = new.id and type = 'reviewed';
  elsif not had_review and has_review
    and not exists (
      select 1 from public.feed_events
      where read_id = new.id and type in ('finished_read', 'reviewed')
        and created_at > now() - interval '24 hours'
    ) then
    delete from public.feed_events where read_id = new.id and type = 'reviewed';
    insert into public.feed_events (actor_id, type, work_id, read_id)
    values (new.user_id, 'reviewed', new.work_id, new.id);
  end if;
  return new;
end;
$$;
create trigger feed_after_read_change after insert or update of status, review on public.reads
  for each row execute function private.feed_after_read_change();

-- Runs after api.rank_insert has shifted the bucket, so the position is final. Snapshots the
-- overall rank and (once scores are visible) the score, which shift later as the list grows.
create function private.feed_after_ranking_insert() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  total integer;
  bucket_size integer;
  better integer;
  score numeric;
begin
  select count(*), count(*) filter (where r.bucket = new.bucket),
         count(*) filter (where r.bucket < new.bucket)
  into total, bucket_size, better
  from public.rankings r where r.user_id = new.user_id;
  score := case when total >= 5
    then round(private.score_tenths(new.bucket, new.position, bucket_size) / 10.0, 1) end;
  delete from public.feed_events
  where actor_id = new.user_id and work_id = new.work_id and type = 'ranked';
  insert into public.feed_events (actor_id, type, work_id, payload)
  values (
    new.user_id, 'ranked', new.work_id,
    jsonb_build_object('bucket', new.bucket, 'rank', better + new.position + 1, 'score', score)
  );
  return new;
end;
$$;
create trigger feed_after_ranking_insert after insert on public.rankings
  for each row execute function private.feed_after_ranking_insert();

create function private.feed_after_ranking_delete() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.feed_events
  where actor_id = old.user_id and work_id = old.work_id and type = 'ranked';
  return old;
end;
$$;
create trigger feed_after_ranking_delete after delete on public.rankings
  for each row execute function private.feed_after_ranking_delete();

create function private.feed_after_follow_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.feed_events
    where actor_id = old.follower_id and subject_user_id = old.followee_id and type = 'followed';
    return old;
  end if;
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status = 'pending') then
    insert into public.feed_events (actor_id, type, subject_user_id)
    values (new.follower_id, 'followed', new.followee_id);
  end if;
  return new;
end;
$$;
create trigger feed_after_follow_change after insert or update of status or delete on public.follows
  for each row execute function private.feed_after_follow_change();

revoke all on function private.feed_after_shelf_change() from public;
revoke all on function private.feed_after_read_change() from public;
revoke all on function private.feed_after_ranking_insert() from public;
revoke all on function private.feed_after_ranking_delete() from public;
revoke all on function private.feed_after_follow_change() from public;

create index feed_events_read on public.feed_events (read_id) where read_id is not null;
create index feed_events_actor_work on public.feed_events (actor_id, work_id, type);
create index feed_events_subject on public.feed_events (subject_user_id) where subject_user_id is not null;

-- ---------------------------------------------------------------------------------------------
-- Home feed: my events and those of people I follow (accepted), minus people I muted. Fan-out
-- on read; RLS on feed_events still removes private and blocked content. Clients page with
-- keyset filters on (created_at, id).
-- ---------------------------------------------------------------------------------------------

create view public.home_feed with (security_invoker = true) as
select e.*
from public.feed_events e
where (
    e.actor_id = (select auth.uid())
    or exists (
      select 1 from public.follows f
      where f.follower_id = (select auth.uid()) and f.followee_id = e.actor_id
        and f.status = 'accepted'
    )
  )
  and not exists (
    select 1 from public.mutes m
    where m.muter_id = (select auth.uid()) and m.muted_id = e.actor_id
  );

grant select on public.home_feed to anon, authenticated, app_writer, service_role;

-- A user's own activity, for profile pages: just their events (RLS decides who sees them).
-- Clients query feed_events directly with actor_id = …; no view needed.

-- ---------------------------------------------------------------------------------------------
-- Profile stats. SECURITY INVOKER, so reads/rankings RLS decides what counts: a private
-- profile you can't see yields zeros and nulls. `p_year` is the viewer's calendar year.
-- Pages use the read's edition, else the shelved edition, else the median of the work's
-- editions (an estimate, which the app labels as such).
-- ---------------------------------------------------------------------------------------------

create function public.profile_stats(p_user_id uuid, p_year integer) returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with finished as (
    select r.id, r.work_id, r.rating, r.finished_on,
           coalesce(re.page_count, se.page_count, (
             select percentile_disc(0.5) within group (order by e.page_count)
             from public.editions e where e.work_id = r.work_id and e.page_count is not null
           )) as pages
    from public.reads r
    left join public.editions re on re.id = r.edition_id
    left join public.shelf_entries s on s.user_id = r.user_id and s.work_id = r.work_id
    left join public.editions se on se.id = s.edition_id
    where r.user_id = p_user_id and r.status = 'finished'
  ),
  this_year as (
    select * from finished where extract(year from finished_on) = p_year
  ),
  ranked as (
    select b.bucket, b.score from public.ranked_books b where b.user_id = p_user_id
  ),
  authors as (
    select a.id, a.name, count(distinct f.work_id) as books
    from finished f
    join public.work_authors wa on wa.work_id = f.work_id and wa.role = 'author'
    join public.authors a on a.id = wa.author_id
    group by a.id, a.name
    order by books desc, a.name
    limit 3
  )
  select jsonb_build_object(
    'year', p_year,
    'books_this_year', (select count(*) from this_year),
    'pages_this_year', (select coalesce(sum(pages), 0) from this_year),
    'books_read', (select count(distinct work_id) from finished),
    'average_rating', (select round(avg(rating), 2) from finished where rating is not null),
    'ratings_count', (select count(*) from finished where rating is not null),
    'top_authors', coalesce(
      (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'books', books)) from authors),
      '[]'::jsonb
    ),
    'ranked_count', (select count(*) from ranked),
    'bucket_counts', jsonb_build_object(
      'loved', (select count(*) from ranked where bucket = 'loved'),
      'fine', (select count(*) from ranked where bucket = 'fine'),
      'disliked', (select count(*) from ranked where bucket = 'disliked')
    ),
    -- Eleven bins: 0–0.9, 1–1.9, …, 9–9.9, and 10. Null until scores are visible.
    'score_distribution', case when exists (select 1 from ranked where score is not null) then (
      select jsonb_agg(
        (select count(*) from ranked where floor(score)::integer = bin) order by bin
      )
      from generate_series(0, 10) as bin
    ) end
  );
$$;

revoke all on function public.profile_stats(uuid, integer) from public;
grant execute on function public.profile_stats(uuid, integer) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- Write API (called by Edge Functions as app_writer). The tables' RLS and triggers still
-- apply: following across a block raises `blocked`, private accounts get a request.
-- ---------------------------------------------------------------------------------------------

-- Is there an onboarded profile with this id that the caller can see?
create function private.visible_profile(p_id uuid) returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = p_id and username is not null);
$$;
revoke all on function private.visible_profile(uuid) from public;
grant execute on function private.visible_profile(uuid) to app_writer;

create function private.follow_status(p_follower uuid, p_followee uuid) returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select status::text from public.follows where follower_id = p_follower and followee_id = p_followee),
    'none'
  );
$$;
revoke all on function private.follow_status(uuid, uuid) from public;
grant execute on function private.follow_status(uuid, uuid) to app_writer;

-- Follow someone (a request if they're private). Idempotent. Returns 'pending' or 'accepted'.
create function api.follow(p_user_id uuid) returns text
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := private.uid();
begin
  if p_user_id = uid then
    perform private.raise_app_error('invalid_input', 'cannot follow yourself');
  end if;
  if not private.visible_profile(p_user_id) then
    perform private.raise_app_error('profile_not_found');
  end if;
  insert into public.follows (follower_id, followee_id) values (uid, p_user_id)
  on conflict do nothing;
  return private.follow_status(uid, p_user_id);
end;
$$;

-- Unfollow, or cancel a pending request. Idempotent. Returns 'none'.
create function api.unfollow(p_user_id uuid) returns text
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := private.uid();
begin
  delete from public.follows where follower_id = uid and followee_id = p_user_id;
  return 'none';
end;
$$;

-- Accept or decline someone's request to follow me.
create function api.respond_to_follow_request(p_follower_id uuid, p_accept boolean) returns text
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := private.uid();
begin
  if p_accept then
    update public.follows set status = 'accepted'
    where follower_id = p_follower_id and followee_id = uid and status = 'pending';
  else
    delete from public.follows
    where follower_id = p_follower_id and followee_id = uid and status = 'pending';
  end if;
  if not found then
    perform private.raise_app_error('follow_request_not_found');
  end if;
  return private.follow_status(p_follower_id, uid);
end;
$$;

-- Stop someone following me (without blocking them). Idempotent.
create function api.remove_follower(p_follower_id uuid) returns text
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := private.uid();
begin
  delete from public.follows where follower_id = p_follower_id and followee_id = uid;
  return 'none';
end;
$$;

-- Block or unblock. Blocking removes follows both ways (trigger). Idempotent.
create function api.set_block(p_user_id uuid, p_blocked boolean) returns boolean
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := private.uid();
begin
  if p_user_id = uid then
    perform private.raise_app_error('invalid_input', 'cannot block yourself');
  end if;
  if p_blocked then
    -- Already blocked: their profile is hidden from us now, so check this first.
    if exists (select 1 from public.blocks where blocker_id = uid and blocked_id = p_user_id) then
      return true;
    end if;
    if not private.visible_profile(p_user_id) then
      perform private.raise_app_error('profile_not_found');
    end if;
    insert into public.blocks (blocker_id, blocked_id) values (uid, p_user_id)
    on conflict do nothing;
  else
    delete from public.blocks where blocker_id = uid and blocked_id = p_user_id;
  end if;
  return p_blocked;
end;
$$;

-- Mute or unmute (a feed filter only; they can still see and follow you). Idempotent.
create function api.set_mute(p_user_id uuid, p_muted boolean) returns boolean
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := private.uid();
begin
  if p_user_id = uid then
    perform private.raise_app_error('invalid_input', 'cannot mute yourself');
  end if;
  if p_muted then
    if not private.visible_profile(p_user_id) then
      perform private.raise_app_error('profile_not_found');
    end if;
    insert into public.mutes (muter_id, muted_id) values (uid, p_user_id)
    on conflict do nothing;
  else
    delete from public.mutes where muter_id = uid and muted_id = p_user_id;
  end if;
  return p_muted;
end;
$$;

-- The owner of a report target that the reporter has blocked, or null. A block hides profiles and
-- reads in both directions under RLS, but blocking someone and then reporting them is the usual
-- safety flow, so that case needs a definer lookup. It only answers for targets whose owner the
-- reporter blocked: it reveals nothing they couldn't see before the block.
create function private.blocked_report_target_owner(
  p_reporter uuid,
  p_target_type public.report_target,
  p_target_id uuid
) returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select owner
  from (
    select p.id as owner from public.profiles p
    where p_target_type = 'profile' and p.id = p_target_id and p.username is not null
    union all
    select r.user_id from public.reads r
    where p_target_type = 'read' and r.id = p_target_id
  ) t
  where exists (
    select 1 from public.blocks b where b.blocker_id = p_reporter and b.blocked_id = t.owner
  )
  limit 1;
$$;
revoke all on function private.blocked_report_target_owner(uuid, public.report_target, uuid)
  from public;
grant execute on function private.blocked_report_target_owner(uuid, public.report_target, uuid)
  to app_writer;

-- File a report about a profile or a read (review): something the reporter can see, or that
-- belongs to someone they blocked; never their own. A second report on the same target while
-- the first is open returns the first.
create function api.file_report(
  p_target_type public.report_target,
  p_target_id uuid,
  p_reason public.report_reason,
  p_details text
) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := private.uid();
  owner uuid;
  report_id uuid;
begin
  if p_target_type = 'profile' then
    if private.visible_profile(p_target_id) then
      owner := p_target_id;
    end if;
  elsif p_target_type = 'read' then
    select user_id into owner from public.reads where id = p_target_id;
  else
    perform private.raise_app_error('invalid_input', 'unsupported report target');
  end if;
  if owner is null then
    owner := private.blocked_report_target_owner(uid, p_target_type, p_target_id);
  end if;
  if owner is null then
    perform private.raise_app_error('not_found');
  end if;
  if owner = uid then
    perform private.raise_app_error('invalid_input', 'cannot report yourself');
  end if;

  insert into public.reports (reporter_id, target_type, target_id, reason, details)
  values (uid, p_target_type, p_target_id, p_reason, nullif(btrim(p_details), ''))
  on conflict (reporter_id, target_type, target_id) where status = 'open' do nothing
  returning id into report_id;
  if report_id is null then
    select id into report_id from public.reports
    where reporter_id = uid and target_type = p_target_type and target_id = p_target_id
      and status = 'open';
  end if;
  return report_id;
end;
$$;

-- The caller's blocked accounts, for the list in settings. Profiles RLS hides a blocked
-- person's profile from the blocker too (and that stays), so naming them needs a definer
-- helper; it lives in `private` (never exposed) and only ever returns the caller's own blocks.
create function private.blocked_accounts_of(p_blocker uuid)
returns table (user_id uuid, username text, display_name text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.username, p.display_name, b.created_at
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = p_blocker
  order by b.created_at desc, p.id;
$$;
revoke all on function private.blocked_accounts_of(uuid) from public;
grant execute on function private.blocked_accounts_of(uuid) to app_writer;

create function api.blocked_accounts()
returns table (user_id uuid, username text, display_name text, blocked_at timestamptz)
language sql
stable
set search_path = ''
as $$
  select * from private.blocked_accounts_of(private.uid());
$$;

revoke all on function api.follow(uuid) from public;
revoke all on function api.unfollow(uuid) from public;
revoke all on function api.respond_to_follow_request(uuid, boolean) from public;
revoke all on function api.remove_follower(uuid) from public;
revoke all on function api.set_block(uuid, boolean) from public;
revoke all on function api.set_mute(uuid, boolean) from public;
revoke all on function api.blocked_accounts() from public;
revoke all on function api.file_report(public.report_target, uuid, public.report_reason, text) from public;
grant execute on function api.follow(uuid) to app_writer;
grant execute on function api.unfollow(uuid) to app_writer;
grant execute on function api.respond_to_follow_request(uuid, boolean) to app_writer;
grant execute on function api.remove_follower(uuid) to app_writer;
grant execute on function api.set_block(uuid, boolean) to app_writer;
grant execute on function api.set_mute(uuid, boolean) to app_writer;
grant execute on function api.blocked_accounts() to app_writer;
grant execute on function api.file_report(public.report_target, uuid, public.report_reason, text) to app_writer;

-- ---------------------------------------------------------------------------------------------
-- Moderation: open reports with enough context to triage in the dashboard (PLAN §9). In the
-- unexposed private schema and readable only by the dashboard's roles.
-- ---------------------------------------------------------------------------------------------

create view private.open_reports as
select
  r.id,
  r.created_at,
  r.target_type,
  r.target_id,
  r.reason,
  r.details,
  reporter.username as reporter_username,
  coalesce(target_profile.username, read_owner.username) as target_username,
  target_read.review as target_review,
  (select count(*) from public.reports o
   where o.target_type = r.target_type and o.target_id = r.target_id and o.status = 'open')
    as open_reports_on_target
from public.reports r
join public.profiles reporter on reporter.id = r.reporter_id
left join public.profiles target_profile
  on r.target_type = 'profile' and target_profile.id = r.target_id
left join public.reads target_read on r.target_type = 'read' and target_read.id = r.target_id
left join public.profiles read_owner on read_owner.id = target_read.user_id
where r.status = 'open'
order by r.created_at;

revoke all on private.open_reports from public, anon, authenticated, app_writer;
grant select on private.open_reports to service_role;
