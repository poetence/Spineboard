-- Feed visibility matrix (PLAN M5): for one viewer, every combination of the actor's privacy,
-- the follow state, a block in either direction and a mute. Checks the home feed and the raw
-- feed_events (profile activity) against the rules:
--   home feed: own events, plus actors I follow (accepted) whom I haven't muted, never across
--              a block;
--   activity:  anyone I can view (public, or private and I'm an accepted follower), never
--              across a block; mutes don't apply.
begin;
select plan(6);

select tests.create_member('viewer');
insert into public.works (id, title) values ('00000000-0000-0000-0000-0000000d0001', 'Matrix Book');

create temp table cases (
  actor text primary key,
  is_private boolean,
  follow text,   -- what the viewer asked for: none, pending, accepted
  block text,    -- none, viewer_blocks, blocks_viewer
  muted boolean
);
insert into cases
select format('m%s%s%s%s', p::integer, fi, bi, m::integer), p, f, b, m
from unnest(array[false, true]) p,
     unnest(array['none', 'pending', 'accepted']) with ordinality as fs(f, fi),
     unnest(array['none', 'viewer_blocks', 'blocks_viewer']) with ordinality as bs(b, bi),
     unnest(array[false, true]) m;
grant select on cases to authenticated, anon;

do $$
declare
  c record;
  actor uuid;
  viewer uuid := tests.uid('viewer');
begin
  for c in select * from cases loop
    actor := tests.create_member(c.actor, c.is_private);
    insert into public.shelf_entries (user_id, work_id, status)
    values (actor, '00000000-0000-0000-0000-0000000d0001', 'want_to_read');
    if c.follow <> 'none' then
      -- The trigger makes this pending for private accounts and accepted for public ones.
      insert into public.follows (follower_id, followee_id) values (viewer, actor);
      if c.follow = 'accepted' then
        update public.follows set status = 'accepted' where follower_id = viewer and followee_id = actor;
      end if;
    end if;
    if c.muted then
      insert into public.mutes (muter_id, muted_id) values (viewer, actor);
    end if;
    if c.block = 'viewer_blocks' then
      insert into public.blocks (blocker_id, blocked_id) values (viewer, actor);
    elsif c.block = 'blocks_viewer' then
      insert into public.blocks (blocker_id, blocked_id) values (actor, viewer);
    end if;
  end loop;
end;
$$;

-- What the rules say. A public account accepts follows at once; a block ends follows.
create temp view expected as
select actor,
       block = 'none' and not muted and effective_follow = 'accepted' as in_home,
       block = 'none' and (not is_private or effective_follow = 'accepted') as in_activity
from (
  select *, case when follow = 'none' then 'none'
                 when not is_private then 'accepted'
                 else follow end as effective_follow
  from cases
) c;
grant select on expected to authenticated, anon;

select is((select count(*)::integer from cases), 36, 'the matrix covers 36 combinations');

select tests.act_as('viewer');
select is_empty(
  $$ select e.actor, e.in_home from expected e
     where e.in_home <> exists (
       select 1 from public.home_feed h
       where h.actor_id = tests.uid(e.actor) and h.type = 'want_to_read'
     ) $$,
  'the home feed matches the rules for every combination'
);
select is_empty(
  $$ select e.actor, e.in_activity from expected e
     where e.in_activity <> exists (
       select 1 from public.feed_events f
       where f.actor_id = tests.uid(e.actor) and f.type = 'want_to_read'
     ) $$,
  'profile activity matches the rules for every combination'
);
select is(
  (select count(*)::integer from public.home_feed where type = 'want_to_read'), 3,
  '... and the home feed is not trivially empty (two public follows, one accepted private one)'
);

select tests.act_as_postgres();
insert into public.shelf_entries (user_id, work_id, status)
values (tests.uid('viewer'), '00000000-0000-0000-0000-0000000d0001', 'reading');
select tests.act_as('viewer');
select ok(
  exists (select 1 from public.home_feed where actor_id = tests.uid('viewer') and type = 'started_reading'),
  'your own events are in your home feed'
);

select tests.act_as_anon();
select is_empty($$ select 1 from public.home_feed $$, 'signed out, the home feed is empty');

select * from finish();
rollback;
