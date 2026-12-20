-- Ranking writes: versioning (the 409 path), server-side replay of the insertion search,
-- re-rank, removal, dense positions, the ranked_books view (scores, threshold, privacy) and
-- who can call the functions.
begin;
select plan(34);

select tests.create_member('ranker');
select tests.create_member('other');
select tests.create_member('hidden', true);

insert into public.works (id, title) values
  ('00000000-0000-0000-0000-00000000b001', 'Rank Test One'),
  ('00000000-0000-0000-0000-00000000b002', 'Rank Test Two'),
  ('00000000-0000-0000-0000-00000000b003', 'Rank Test Three'),
  ('00000000-0000-0000-0000-00000000b004', 'Rank Test Four'),
  ('00000000-0000-0000-0000-00000000b005', 'Rank Test Five'),
  ('00000000-0000-0000-0000-00000000b006', 'Rank Test Six');
insert into public.shelf_entries (user_id, work_id, status)
select tests.uid('ranker'), id, case when id = '00000000-0000-0000-0000-00000000b006'
  then 'want_to_read'::public.shelf_status else 'read' end
from public.works where title like 'Rank Test %';

create function pg_temp.w(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-00000000b00' || n)::uuid
$$;
create function pg_temp.cmp(n integer, outcome text) returns jsonb language sql as $$
  select jsonb_build_object('opponent_work_id', pg_temp.w(n), 'outcome', outcome)
$$;
create function pg_temp.v() returns bigint language sql as $$
  select coalesce((select version from public.ranking_state where user_id = tests.uid('ranker')), 0)
$$;
-- The caller's bucket, best first, as book numbers.
create function pg_temp.bucket(b public.rank_bucket) returns integer[] language sql as $$
  select coalesce(array_agg(right(work_id::text, 1)::integer order by position), '{}')
  from public.rankings where user_id = tests.uid('ranker') and bucket = b
$$;
create function pg_temp.positions(b public.rank_bucket) returns integer[] language sql as $$
  select coalesce(array_agg(position order by position), '{}')
  from public.rankings where user_id = tests.uid('ranker') and bucket = b
$$;

select tests.act_as('ranker', 'app_writer');

-- First book: nothing to compare against.
select is(api.rank_insert(pg_temp.w(1), 'loved', 0, 0, '[]'), 1::bigint,
          'ranking the first book returns version 1');
select throws_ok($$ select api.rank_insert(pg_temp.w(2), 'loved', 1, 0,
                    jsonb_build_array(pg_temp.cmp(1, 'opponent_better'))) $$,
                 'P0001', 'app:ranking_conflict', 'a stale version is a conflict (409 path)');
select is(pg_temp.bucket('loved'), array[1], '... and changes nothing');
select throws_ok($$ select api.rank_insert(pg_temp.w(6), 'loved', 0, pg_temp.v(), '[]') $$,
                 'P0001', 'app:book_not_read', 'only books on the read shelf can be ranked');

-- Second book: one comparison against the only book.
select is(api.rank_insert(pg_temp.w(2), 'loved', 1, pg_temp.v(),
            jsonb_build_array(pg_temp.cmp(1, 'opponent_better'))), 2::bigint,
          'ranking below the first book bumps the version');
select is(pg_temp.bucket('loved'), array[1, 2], '... and places it second');

-- The server replays the search: answers must be about the right books and lead to the position.
select throws_ok($$ select api.rank_insert(pg_temp.w(3), 'loved', 0, pg_temp.v(),
                    jsonb_build_array(pg_temp.cmp(1, 'subject_better'))) $$,
                 'P0001', 'app:invalid_input', 'the first comparison must be against the middle book');
select throws_ok($$ select api.rank_insert(pg_temp.w(3), 'loved', 0, pg_temp.v(), '[]') $$,
                 'P0001', 'app:invalid_input', 'an unfinished search is rejected');
select throws_ok($$ select api.rank_insert(pg_temp.w(3), 'loved', 0, pg_temp.v(),
                    jsonb_build_array(pg_temp.cmp(2, 'too_close'))) $$,
                 'P0001', 'app:invalid_input', 'a position the answers do not lead to is rejected');
select throws_ok($$ select api.rank_insert(pg_temp.w(3), 'loved', 1, pg_temp.v(),
                    jsonb_build_array(pg_temp.cmp(2, 'too_close'), pg_temp.cmp(1, 'subject_better'))) $$,
                 'P0001', 'app:invalid_input', 'answers after "too close" are rejected');
select throws_ok($$ select api.rank_insert(pg_temp.w(3), 'loved', 1, pg_temp.v(), '{}') $$,
                 'P0001', 'app:invalid_input', 'comparisons must be an array');

select lives_ok($$ select api.rank_insert(pg_temp.w(3), 'loved', 1, pg_temp.v(),
                   jsonb_build_array(pg_temp.cmp(2, 'subject_better'), pg_temp.cmp(1, 'opponent_better'))) $$,
                'a full search places the book');
select is(pg_temp.bucket('loved'), array[1, 3, 2], '... between the two books it was compared with');
select is((select array_agg(right(opponent_work_id::text, 1)::integer || ':' || outcome order by opponent_work_id desc)
           from public.ranking_comparisons
           where user_id = tests.uid('ranker') and subject_work_id = pg_temp.w(3)),
          array['2:subject_better', '1:opponent_better'], '... and logs each comparison (one transaction, so compared as a set)');

-- "Too close to call" places the book directly above the pivot.
select lives_ok($$ select api.rank_insert(pg_temp.w(4), 'loved', 1, pg_temp.v(),
                   jsonb_build_array(pg_temp.cmp(3, 'too_close'))) $$,
                'too close places the book above the pivot');
select is(pg_temp.bucket('loved'), array[1, 4, 3, 2], '... at the pivot''s old spot');

-- Re-rank moves the book and closes the gap it leaves.
select lives_ok($$ select api.rank_insert(pg_temp.w(1), 'fine', 0, pg_temp.v(), '[]') $$,
                're-ranking moves a book to another bucket');
select is(pg_temp.bucket('loved'), array[4, 3, 2], '... it leaves its old bucket');
select is(pg_temp.positions('loved'), array[0, 1, 2], '... whose positions stay dense');
select is(pg_temp.bucket('fine'), array[1], '... and joins the new one');

-- Scores: hidden below five ranked books, then they match src/ranking/score.ts.
select is((select count(*)::integer from public.ranked_books
           where user_id = tests.uid('ranker') and score is not null), 0,
          'scores stay hidden with four ranked books');
select lives_ok($$ select api.rank_insert(pg_temp.w(5), 'disliked', 0, pg_temp.v(), '[]') $$,
                'a fifth book');
select results_eq(
  $$ select right(work_id::text, 1)::integer, overall_rank, score from public.ranked_books
     where user_id = tests.uid('ranker') order by overall_rank $$,
  $$ values (4, 1, 10.0::numeric(3,1)), (3, 2, 9.0), (2, 3, 8.0), (1, 4, 6.9), (5, 5, 3.9) $$,
  'with five books, overall rank and scores follow loved → fine → disliked');
select is(pg_temp.v(), 6::bigint, 'every change bumped the version');

-- A re-read moves the shelf to 'reading'; the book can still be re-ranked.
select tests.act_as_postgres();
update public.shelf_entries set status = 'reading'
  where user_id = tests.uid('ranker') and work_id = pg_temp.w(1);
insert into public.reads (user_id, work_id, status, finished_on)
  values (tests.uid('ranker'), pg_temp.w(6), 'finished', current_date);
select tests.act_as('ranker', 'app_writer');
select lives_ok($$ select api.rank_insert(pg_temp.w(1), 'fine', 0, pg_temp.v(), '[]') $$,
                'a ranked book can be re-ranked while it is being re-read');
select is(pg_temp.bucket('fine'), array[1], '... and stays ranked');
-- w6 is only on the want-to-read shelf but has a finished read: it can be ranked.
select lives_ok($$ select api.rank_insert(pg_temp.w(6), 'disliked', 1, pg_temp.v(),
                   jsonb_build_array(pg_temp.cmp(5, 'opponent_better'))) $$,
                'a book with a finished read can be ranked whatever its shelf');

-- Removal.
select throws_ok($$ select api.rank_remove(pg_temp.w(4), 0) $$,
                 'P0001', 'app:ranking_conflict', 'removal checks the version too');
select lives_ok($$ select api.rank_remove(pg_temp.w(4), pg_temp.v()) $$, 'a book can be removed');
select is(pg_temp.bucket('loved'), array[3, 2], '... and its bucket closes up');
select is(pg_temp.positions('loved'), array[0, 1], '... with dense positions');

-- Someone else can't touch this ranking (their state and rows are their own).
select tests.act_as('other', 'app_writer');
select throws_ok($$ select api.rank_remove(pg_temp.w(3), 0) $$,
                 'P0001', 'app:ranking_not_found', 'another user cannot remove your rankings');

-- Only the write path can call these.
select tests.act_as('ranker', 'authenticated');
select throws_ok($$ select api.rank_insert(pg_temp.w(5), 'loved', 0, 0, '[]') $$, '42501',
                 null, 'clients cannot call the ranking API directly');

-- The view follows the rankings' privacy rules.
select tests.act_as_postgres();
insert into public.rankings (user_id, work_id, bucket, position)
values (tests.uid('hidden'), pg_temp.w(1), 'loved', 0);
select tests.act_as_anon();
select is((select count(*)::integer from public.ranked_books where user_id = tests.uid('hidden')), 0,
          'a private account''s ranked books are hidden from strangers');

select * from finish();
rollback;
