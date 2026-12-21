-- Library import: starting, adding rows, applying them without overwriting what you logged or
-- touching the feed, finishing and cancelling, and who can see or call any of it.
begin;
select plan(42);

select tests.create_member('reader');
select tests.create_member('other');

insert into public.works (id, title) values
  ('00000000-0000-0000-0000-0000000c0001', 'Fresh Import Book'),
  ('00000000-0000-0000-0000-0000000c0002', 'Already Shelved Book'),
  ('00000000-0000-0000-0000-0000000c0003', 'Future Dated Book'),
  ('00000000-0000-0000-0000-0000000c0004', 'Wanted Book'),
  ('00000000-0000-0000-0000-0000000c0005', 'Being Read Book');

create temp table t (name text primary key, id uuid);
grant all on t to app_writer, authenticated, anon;

-- Read-only peeks that ignore RLS (as postgres).
create function pg_temp.item(imp uuid, pos integer) returns text language sql security definer as $$
  select status::text || coalesce(':' || (payload is null)::text, '')
  from public.import_items where import_id = imp and position = pos
$$;
create function pg_temp.events(who text) returns bigint language sql security definer as $$
  select count(*) from public.feed_events where actor_id = tests.uid(who)
$$;
grant execute on function pg_temp.item(uuid, integer) to app_writer;
grant execute on function pg_temp.events(text) to app_writer;

-- Starting ------------------------------------------------------------------------------------
select tests.act_as('reader', 'app_writer');
insert into t select 'first', id from api.import_start('goodreads', 2);
select is((select status::text from public.imports where id = (select id from t where name = 'first')),
          'running', 'starting an import makes a running import');
select is(api.import_add_items((select id from t where name = 'first'), '[
  {"position": 0, "title": "Left Behind", "author": null, "isbn13": null,
   "payload": {"shelf": "want_to_read", "reads": []}}
]'), 1, 'rows can be added');
insert into t select 'second', id from api.import_start('storygraph', 4);
select is((select status::text from public.imports where id = (select id from t where name = 'first')),
          'cancelled', 'starting another import cancels the running one');
select is(pg_temp.item((select id from t where name = 'first'), 0), 'skipped:true',
          '... skipping its waiting rows and dropping their details');
select throws_ok($$ select api.import_add_items((select id from t where name = 'first'), '[]') $$,
                 'P0001', 'app:import_finished', 'a cancelled import takes no more rows');

-- Adding --------------------------------------------------------------------------------------
select is(api.import_add_items((select id from t where name = 'second'), '[
  {"position": 0, "title": "Fresh Import Book", "author": "A. Writer", "isbn13": "9780000000002",
   "payload": {"shelf": "read", "reads": [
     {"status": "finished", "startedOn": "2024-01-02", "finishedOn": "2024-01-20", "rating": 4.5,
      "review": "Loved it.", "hasSpoilers": true, "isReread": false}]}},
  {"position": 1, "title": "Already Shelved Book", "author": null, "isbn13": null,
   "payload": {"shelf": "read", "reads": [
     {"status": "finished", "startedOn": null, "finishedOn": "2023-05-01", "rating": 3,
      "review": null, "hasSpoilers": false, "isReread": false}]}},
  {"position": 2, "title": "Future Dated Book", "author": null, "isbn13": null,
   "payload": {"shelf": "read", "reads": [
     {"status": "finished", "startedOn": null, "finishedOn": "2999-01-01", "rating": null,
      "review": null, "hasSpoilers": false, "isReread": false}]}}
]'), 3, 'three rows added');
select is(api.import_add_items((select id from t where name = 'second'), '[
  {"position": 0, "title": "Retried", "author": null, "isbn13": null,
   "payload": {"shelf": "read", "reads": []}}
]'), 0, 'a retried batch adds nothing twice');
select throws_ok($$ select api.import_add_items((select id from t where name = 'second'), '[
  {"position": 4, "title": "Too far", "author": null, "isbn13": null,
   "payload": {"shelf": "read", "reads": []}}]') $$,
  'P0001', 'app:invalid_input', 'a position beyond the total is refused');
select throws_ok($$ select api.import_add_items((select id from t where name = 'second'), '[
  {"position": 3, "title": "Bad ISBN", "author": null, "isbn13": "123",
   "payload": {"shelf": "read", "reads": []}}]') $$,
  '23514', null, 'the table checks the ISBN shape too');

-- Applying ------------------------------------------------------------------------------------
-- reader already has the second book on their shelf, as "reading", with one finished read.
select api.log_read(null, '00000000-0000-0000-0000-0000000c0002', null, 'finished', null,
                    '2023-05-01', 4, null, false, false);
select api.set_shelf('00000000-0000-0000-0000-0000000c0002', 'reading', null);
select is(pg_temp.events('reader') > 0, true, 'normal logging makes feed events');
select tests.act_as_postgres();
create temp table before as select pg_temp.events('reader') as n;
grant select on before to app_writer;
select tests.act_as('reader', 'app_writer');

select is(api.import_apply((select id from t where name = 'second'), 0,
                           '00000000-0000-0000-0000-0000000c0001')::text,
          'imported', 'a new book is imported');
select is((select status::text from public.shelf_entries
           where user_id = tests.uid('reader') and work_id = '00000000-0000-0000-0000-0000000c0001'),
          'read', '... onto its shelf');
select results_eq(
  $$ select status::text, started_on, finished_on, rating, review, has_spoilers
     from public.reads
     where user_id = tests.uid('reader') and work_id = '00000000-0000-0000-0000-0000000c0001' $$,
  $$ values ('finished'::text, '2024-01-02'::date, '2024-01-20'::date, 4.5::numeric(2,1),
             'Loved it.'::text, true) $$,
  '... with its read, rating, review and spoiler flag'
);
select is(pg_temp.item((select id from t where name = 'second'), 0), 'imported:true',
          '... and the row keeps no details');
select is(pg_temp.events('reader'), (select n from before), 'importing makes no feed events');

select is(api.import_apply((select id from t where name = 'second'), 1,
                           '00000000-0000-0000-0000-0000000c0002')::text,
          'already_there', 'a book you already logged that way is already there');
select is((select status::text from public.shelf_entries
           where user_id = tests.uid('reader') and work_id = '00000000-0000-0000-0000-0000000c0002'),
          'reading', '... its shelf is untouched');
select is((select count(*) from public.reads
           where user_id = tests.uid('reader') and work_id = '00000000-0000-0000-0000-0000000c0002'),
          1::bigint, '... and the same read is not added twice');

select is(api.import_apply((select id from t where name = 'second'), 2,
                           '00000000-0000-0000-0000-0000000c0003')::text,
          'imported', 'a book with a future date is shelved');
select is((select count(*) from public.reads
           where user_id = tests.uid('reader') and work_id = '00000000-0000-0000-0000-0000000c0003'),
          0::bigint, '... but the future read is left out');
select is(api.import_apply((select id from t where name = 'second'), 2, null)::text,
          'imported', 'applying a settled row again changes nothing');

select api.log_read(null, '00000000-0000-0000-0000-0000000c0003', null, 'finished', null,
                    '2024-06-01', null, null, false, false);
select is(pg_temp.events('reader') > (select n from before), true,
          'logging after an import in the same transaction makes feed events again');

-- Finishing -----------------------------------------------------------------------------------
select throws_ok($$ select api.import_finish((select id from t where name = 'second'), false) $$,
                 'P0001', 'app:invalid_input', 'an import with rows still to come cannot finish');
select api.import_add_items((select id from t where name = 'second'), '[
  {"position": 3, "title": "Nowhere Book", "author": null, "isbn13": null,
   "payload": {"shelf": "want_to_read", "reads": []}}]');
select is(api.import_apply((select id from t where name = 'second'), 3, null)::text,
          'not_found', 'a row with no match is not found');
select is(pg_temp.item((select id from t where name = 'second'), 3), 'not_found:true',
          '... and keeps no details');
select is(api.import_finish((select id from t where name = 'second'), false)::text is not null,
          true, 'once every row is settled the import finishes');
select is((select status::text from public.imports where id = (select id from t where name = 'second')),
          'done', '... as done');

insert into t select 'third', id from api.import_start('goodreads', 2);
select api.import_add_items((select id from t where name = 'third'), '[
  {"position": 0, "title": "Breaks", "author": null, "isbn13": null,
   "payload": {"shelf": "read", "reads": []}},
  {"position": 1, "title": "Never Reached", "author": null, "isbn13": null,
   "payload": {"shelf": "read", "reads": []}}]');
select api.import_fail((select id from t where name = 'third'), 0);
select is(pg_temp.item((select id from t where name = 'third'), 0), 'failed:true',
          'a row that broke is failed');
select is(api.import_finish((select id from t where name = 'third'), true)::text is not null,
          true, 'an import can be cancelled');
select is(pg_temp.item((select id from t where name = 'third'), 1), 'skipped:true',
          '... which skips what was left');

-- Deferring and moving shelves on ----------------------------------------------------------------
select tests.act_as('reader', 'app_writer');
insert into t select 'fourth', id from api.import_start('goodreads', 3);
select api.import_add_items((select id from t where name = 'fourth'), '[
  {"position": 0, "title": "Flaky", "author": null, "isbn13": null,
   "payload": {"shelf": "read", "reads": []}},
  {"position": 1, "title": "Wanted Book", "author": null, "isbn13": null,
   "payload": {"shelf": "read", "reads": [
     {"status": "finished", "startedOn": null, "finishedOn": "2022-02-02", "rating": 4,
      "review": null, "hasSpoilers": false, "isReread": false}]}},
  {"position": 2, "title": "Being Read Book", "author": null, "isbn13": null,
   "payload": {"shelf": "read", "reads": [
     {"status": "finished", "startedOn": null, "finishedOn": "2022-03-03", "rating": null,
      "review": null, "hasSpoilers": false, "isReread": false}]}}
]');
select is(api.import_defer((select id from t where name = 'fourth'), 0)::text, 'pending',
          'a row a book source failed on waits');
select is((select attempts from public.import_items
           where import_id = (select id from t where name = 'fourth') and position = 0),
          1::smallint, '... counting the attempt');
select api.import_defer((select id from t where name = 'fourth'), 0);
select is(api.import_defer((select id from t where name = 'fourth'), 0)::text, 'failed',
          '... and fails on the third');
select is(pg_temp.item((select id from t where name = 'fourth'), 0), 'failed:true',
          '... dropping its details');

select api.set_shelf('00000000-0000-0000-0000-0000000c0004', 'want_to_read', null);
select api.set_shelf('00000000-0000-0000-0000-0000000c0005', 'reading', null);
select is(api.import_apply((select id from t where name = 'fourth'), 1,
                           '00000000-0000-0000-0000-0000000c0004')::text,
          'imported', 'a finished read for a wanted book is imported');
select is((select status::text from public.shelf_entries
           where user_id = tests.uid('reader') and work_id = '00000000-0000-0000-0000-0000000c0004'),
          'read', '... and moves it from want to read to read');
select api.import_apply((select id from t where name = 'fourth'), 2,
                        '00000000-0000-0000-0000-0000000c0005');
select is((select status::text from public.shelf_entries
           where user_id = tests.uid('reader') and work_id = '00000000-0000-0000-0000-0000000c0005'),
          'reading', 'a book you are reading stays on reading');

-- Who ------------------------------------------------------------------------------------------
select tests.act_as('other', 'app_writer');
select throws_ok($$ select api.import_add_items((select id from t where name = 'third'), '[]') $$,
                 'P0001', 'app:import_not_found', 'someone else''s import is not found');
select tests.act_as('other');
select is((select count(*) from public.imports), 0::bigint, 'nobody else sees your imports');
select is((select count(*) from public.import_items), 0::bigint, '... or their rows');
select tests.act_as_anon();
select is((select count(*) from public.import_items), 0::bigint, '... signed out either');
select tests.act_as('reader');
select throws_ok($$ insert into public.imports (user_id, source, total)
                    values (tests.uid('reader'), 'goodreads', 1) $$,
                 '42501', null, 'clients cannot write imports directly');

select * from finish();
rollback;
