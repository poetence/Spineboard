-- Feed events written by triggers (shelves, reads, rankings, follows) and their noise rules,
-- plus profile_stats.
begin;
select plan(41);

select tests.create_member('reader');
select tests.create_member('friend');
select tests.create_member('secret', true);

insert into public.works (id, title)
select ('00000000-0000-0000-0000-0000000c00' || lpad(n::text, 2, '0'))::uuid, 'Feed Book ' || n
from generate_series(1, 12) n;

create function pg_temp.w(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000c00' || lpad(n::text, 2, '0'))::uuid
$$;
-- How many events of a type the reader has (optionally for one book).
create function pg_temp.n(t text, w integer default null) returns integer language sql as $$
  select count(*)::integer from public.feed_events
  where actor_id = tests.uid('reader') and type::text = t and (w is null or work_id = pg_temp.w(w))
$$;
create function pg_temp.total(w integer) returns integer language sql as $$
  select count(*)::integer from public.feed_events
  where actor_id = tests.uid('reader') and work_id = pg_temp.w(w)
$$;
create function pg_temp.age(t text, w integer) returns void language sql as $$
  update public.feed_events set created_at = now() - interval '2 days'
  where actor_id = tests.uid('reader') and type::text = t and work_id = pg_temp.w(w)
$$;

-- Shelves ------------------------------------------------------------------------------------
insert into public.shelf_entries (user_id, work_id, status)
values (tests.uid('reader'), pg_temp.w(1), 'want_to_read');
select is(pg_temp.n('want_to_read', 1), 1, 'adding to want to read is an event');
update public.shelf_entries set status = 'reading'
where user_id = tests.uid('reader') and work_id = pg_temp.w(1);
select is(pg_temp.n('started_reading', 1), 1, 'starting a book is an event');
update public.shelf_entries set status = 'want_to_read'
where user_id = tests.uid('reader') and work_id = pg_temp.w(1);
select is(pg_temp.n('want_to_read', 1), 1, 'flipping a shelf back within a day replaces the event');
select pg_temp.age('want_to_read', 1);
select pg_temp.age('started_reading', 1);
update public.shelf_entries set status = 'reading'
where user_id = tests.uid('reader') and work_id = pg_temp.w(1);
update public.shelf_entries set status = 'want_to_read'
where user_id = tests.uid('reader') and work_id = pg_temp.w(1);
select is(pg_temp.n('want_to_read', 1), 2, 'older shelf events are kept');
select is(pg_temp.n('started_reading', 1), 2, '... for every shelf');
update public.shelf_entries set status = 'read'
where user_id = tests.uid('reader') and work_id = pg_temp.w(1);
select is(pg_temp.total(1), 4, 'moving a book to read by hand adds no event');
update public.shelf_entries set updated_at = now()
where user_id = tests.uid('reader') and work_id = pg_temp.w(1);
select is(pg_temp.total(1), 4, 'touching a shelf without changing it adds no event');

-- Reads --------------------------------------------------------------------------------------
insert into public.reads (id, user_id, work_id, status, finished_on, rating)
values ('00000000-0000-0000-0000-0000000ce002', tests.uid('reader'), pg_temp.w(2), 'finished', current_date, 4);
select is(
  (select read_id from public.feed_events where actor_id = tests.uid('reader') and type = 'finished_read'),
  '00000000-0000-0000-0000-0000000ce002'::uuid, 'logging a finished read is an event that points at the read'
);
insert into public.reads (id, user_id, work_id, status)
values ('00000000-0000-0000-0000-0000000ce003', tests.uid('reader'), pg_temp.w(3), 'in_progress');
select is(pg_temp.n('finished_read', 3), 0, 'an in-progress read is not a finished_read event');
update public.reads set status = 'finished', finished_on = current_date
where id = '00000000-0000-0000-0000-0000000ce003';
select is(pg_temp.n('finished_read', 3), 1, 'finishing it is');
update public.reads set review = 'Loved it.' where id = '00000000-0000-0000-0000-0000000ce002';
select is(pg_temp.n('reviewed', 2), 0, 'a review added the same day shows on the finished_read card instead');
select pg_temp.age('finished_read', 3);
update public.reads set review = 'Better on reflection.' where id = '00000000-0000-0000-0000-0000000ce003';
select is(pg_temp.n('reviewed', 3), 1, 'a review added later is its own event');
update public.reads set review = 'Even better.' where id = '00000000-0000-0000-0000-0000000ce003';
select is(pg_temp.n('reviewed', 3), 1, 'editing a review is not');
insert into public.reads (user_id, work_id, status) values (tests.uid('reader'), pg_temp.w(4), 'dnf');
select is(pg_temp.total(4), 0, 'a DNF is not an event');
delete from public.reads where id = '00000000-0000-0000-0000-0000000ce002';
select is(pg_temp.total(2), 0, 'deleting a read deletes its events');
update public.reads set review = '  ' where id = '00000000-0000-0000-0000-0000000ce003';
select is(pg_temp.n('reviewed', 3), 0, 'clearing a review deletes its reviewed event');
update public.reads set review = 'Back again.' where id = '00000000-0000-0000-0000-0000000ce003';
update public.reads set status = 'dnf', finished_on = null where id = '00000000-0000-0000-0000-0000000ce003';
select is(pg_temp.total(3), 0, 'a read edited away from finished loses its finished and reviewed events');
update public.reads set status = 'finished', finished_on = current_date where id = '00000000-0000-0000-0000-0000000ce003';
select is(pg_temp.n('finished_read', 3), 1, 'finishing it again is one event');
update public.reads set status = 'in_progress', finished_on = null where id = '00000000-0000-0000-0000-0000000ce003';
update public.reads set status = 'finished', finished_on = current_date where id = '00000000-0000-0000-0000-0000000ce003';
select is(pg_temp.n('finished_read', 3), 1, '... however often the status flips');
update public.reads set rating = 5 where id = '00000000-0000-0000-0000-0000000ce003';
select is(pg_temp.n('finished_read', 3), 1, 'editing a finished read leaves its event alone');

-- Taking a book off your shelves -------------------------------------------------------------
insert into public.shelf_entries (user_id, work_id, status)
values (tests.uid('reader'), pg_temp.w(5), 'want_to_read');
delete from public.shelf_entries where user_id = tests.uid('reader') and work_id = pg_temp.w(5);
select is(pg_temp.total(5), 0, 'removing a book from your shelves deletes its shelf event');
delete from public.shelf_entries where user_id = tests.uid('reader') and work_id = pg_temp.w(1);
select is(pg_temp.n('want_to_read', 1) + pg_temp.n('started_reading', 1), 0,
          '... including older ones');
select is(pg_temp.n('finished_read', 3), 1, 'but not finished reads, which belong to the read');

-- Rankings -----------------------------------------------------------------------------------
insert into public.shelf_entries (user_id, work_id, status)
select tests.uid('reader'), pg_temp.w(n), 'read' from generate_series(7, 12) n;
create function pg_temp.v() returns bigint language sql as $$
  select coalesce((select version from public.ranking_state where user_id = tests.uid('reader')), 0)
$$;
create function pg_temp.cmp(n integer, outcome text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('opponent_work_id', pg_temp.w(n), 'outcome', outcome))
$$;
create function pg_temp.ranked(w integer) returns jsonb language sql as $$
  select payload from public.feed_events
  where actor_id = tests.uid('reader') and type = 'ranked' and work_id = pg_temp.w(w)
$$;

select tests.act_as('reader', 'app_writer');
select api.rank_insert(pg_temp.w(7), 'loved', 0, pg_temp.v(), '[]');
select is(pg_temp.ranked(7), '{"bucket": "loved", "rank": 1, "score": null}'::jsonb,
          'ranking is an event with the rank, and no score before five books');
select api.rank_insert(pg_temp.w(8), 'fine', 0, pg_temp.v(), '[]');
select api.rank_insert(pg_temp.w(9), 'disliked', 0, pg_temp.v(), '[]');
select api.rank_insert(pg_temp.w(10), 'loved', 0, pg_temp.v(), pg_temp.cmp(7, 'subject_better'));
select is(pg_temp.ranked(10)->'rank', '1'::jsonb, 'the rank is the overall rank at the time');
select api.rank_insert(pg_temp.w(11), 'fine', 1, pg_temp.v(), pg_temp.cmp(8, 'opponent_better'));
select is(
  (pg_temp.ranked(11)->>'score')::numeric,
  (select score from public.ranked_books where user_id = tests.uid('reader') and work_id = pg_temp.w(11)),
  'from the fifth book the event snapshots the score'
);
select is(pg_temp.ranked(11)->>'score', '5.5', '... rounded like the displayed score');
select is(pg_temp.ranked(11)->'rank', '4'::jsonb, '... and the overall rank');
select api.rank_insert(pg_temp.w(7), 'disliked', 1, pg_temp.v(), pg_temp.cmp(9, 'opponent_better'));
select is(pg_temp.n('ranked', 7), 1, 're-ranking replaces the book''s ranked event');
select is(pg_temp.ranked(7)->>'bucket', 'disliked', '... with the new placement');
select api.rank_remove(pg_temp.w(7), pg_temp.v());
select is(pg_temp.n('ranked', 7), 0, 'removing a ranking deletes its event');
select tests.act_as_postgres();

-- Follows ------------------------------------------------------------------------------------
create function pg_temp.followed(subject text) returns integer language sql as $$
  select count(*)::integer from public.feed_events
  where actor_id = tests.uid('reader') and type = 'followed' and subject_user_id = tests.uid(subject)
$$;
insert into public.follows (follower_id, followee_id) values (tests.uid('reader'), tests.uid('friend'));
select is(pg_temp.followed('friend'), 1, 'following a public account is an event');
insert into public.follows (follower_id, followee_id) values (tests.uid('reader'), tests.uid('secret'));
select is(pg_temp.followed('secret'), 0, 'a follow request is not');
update public.follows set status = 'accepted'
where follower_id = tests.uid('reader') and followee_id = tests.uid('secret');
select is(pg_temp.followed('secret'), 1, 'it becomes one when accepted');
delete from public.follows where follower_id = tests.uid('reader') and followee_id = tests.uid('friend');
select is(pg_temp.followed('friend'), 0, 'unfollowing deletes the event');
insert into public.blocks (blocker_id, blocked_id) values (tests.uid('secret'), tests.uid('reader'));
select is(pg_temp.followed('secret'), 0, 'a block (which ends the follow) deletes it too');

-- Profile stats ------------------------------------------------------------------------------
select tests.create_member('stats', true);
select tests.create_member('stranger');
insert into public.authors (id, name) values
  ('00000000-0000-0000-0000-0000000ca001', 'Author Alpha'),
  ('00000000-0000-0000-0000-0000000ca002', 'Author Beta');
insert into public.work_authors (work_id, author_id, role, position) values
  (pg_temp.w(1), '00000000-0000-0000-0000-0000000ca001', 'author', 0),
  (pg_temp.w(2), '00000000-0000-0000-0000-0000000ca001', 'author', 0),
  (pg_temp.w(3), '00000000-0000-0000-0000-0000000ca002', 'author', 0);
insert into public.editions (id, work_id, page_count) values
  ('00000000-0000-0000-0000-0000000cb001', pg_temp.w(1), 300),
  ('00000000-0000-0000-0000-0000000cb002', pg_temp.w(2), 200),
  ('00000000-0000-0000-0000-0000000cb003', pg_temp.w(3), 100),
  ('00000000-0000-0000-0000-0000000cb004', pg_temp.w(3), 500),
  ('00000000-0000-0000-0000-0000000cb005', pg_temp.w(3), 900);
insert into public.shelf_entries (user_id, work_id, status, edition_id) values
  (tests.uid('stats'), pg_temp.w(2), 'read', '00000000-0000-0000-0000-0000000cb002');
insert into public.reads (user_id, work_id, edition_id, status, finished_on, rating) values
  (tests.uid('stats'), pg_temp.w(1), '00000000-0000-0000-0000-0000000cb001', 'finished', '2026-03-01', 4),
  (tests.uid('stats'), pg_temp.w(2), null, 'finished', '2026-05-01', 3),
  (tests.uid('stats'), pg_temp.w(2), null, 'finished', '2025-06-01', 5),
  (tests.uid('stats'), pg_temp.w(3), null, 'finished', '2026-07-01', null);
insert into public.reads (user_id, work_id, status) values (tests.uid('stats'), pg_temp.w(1), 'in_progress');
insert into public.rankings (user_id, work_id, bucket, position)
select tests.uid('stats'), pg_temp.w(n), 'loved', n - 1 from generate_series(1, 5) n;

select tests.act_as('stats');
select is(
  public.profile_stats(tests.uid('stats'), 2026) - 'top_authors' - 'score_distribution' - 'bucket_counts',
  jsonb_build_object(
    'year', 2026, 'books_this_year', 3, 'pages_this_year', 1000, 'books_read', 3,
    'average_rating', 4.00, 'ratings_count', 3, 'ranked_count', 5
  ),
  'stats count finished reads this year, pages (read edition, else shelved edition, else the median edition) and all-time ratings'
);
select is(
  public.profile_stats(tests.uid('stats'), 2026)->'top_authors',
  jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-0000-0000-0000000ca001', 'name', 'Author Alpha', 'books', 2),
    jsonb_build_object('id', '00000000-0000-0000-0000-0000000ca002', 'name', 'Author Beta', 'books', 1)
  ),
  'top authors count distinct books read'
);
select is(
  public.profile_stats(tests.uid('stats'), 2026)->'score_distribution',
  '[0, 0, 0, 0, 0, 0, 0, 1, 2, 1, 1]'::jsonb,
  'the score distribution bins scores by whole points (10.0, 9.4, 8.8, 8.2, 7.6)'
);
select tests.act_as('stranger');
select is(
  public.profile_stats(tests.uid('stats'), 2026) - 'top_authors' - 'score_distribution' - 'bucket_counts',
  jsonb_build_object(
    'year', 2026, 'books_this_year', 0, 'pages_this_year', 0, 'books_read', 0,
    'average_rating', null, 'ratings_count', 0, 'ranked_count', 0
  ),
  'a private profile''s stats are empty to people who don''t follow it'
);
select is(public.profile_stats(tests.uid('stats'), 2026)->'score_distribution', 'null'::jsonb,
          '... including the score distribution');

select * from finish();
rollback;
