-- Shelf and read writes: consistency rules, validation, ownership and who can call them.
begin;
select plan(24);

select tests.create_member('reader');
select tests.create_member('other');

insert into public.works (id, title) values
  ('00000000-0000-0000-0000-00000000a001', 'Shelf Test Book'),
  ('00000000-0000-0000-0000-00000000a002', 'Another Test Book');
insert into public.editions (id, work_id) values
  ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-00000000a001'),
  ('00000000-0000-0000-0000-00000000e002', '00000000-0000-0000-0000-00000000a002');

create temp table t (name text primary key, id uuid);
grant all on t to app_writer;

create function pg_temp.shelf(who text, work uuid) returns text language sql as $$
  select status::text from public.shelf_entries where user_id = tests.uid(who) and work_id = work
$$;

select tests.act_as('reader', 'app_writer');

-- set_shelf
select is((api.set_shelf('00000000-0000-0000-0000-00000000a001', 'want_to_read', null)).status::text,
          'want_to_read', 'set_shelf adds a book to a shelf');
select is((api.set_shelf('00000000-0000-0000-0000-00000000a001', 'reading', null)).status::text,
          'reading', '... and moves it');
select ok((api.set_shelf('00000000-0000-0000-0000-00000000a001', null, null)) is null,
          'set_shelf with no status removes it');
select is(pg_temp.shelf('reader', '00000000-0000-0000-0000-00000000a001'), null, '... it is gone');
select throws_ok($$ select api.set_shelf('00000000-0000-0000-0000-00000000ffff', 'read', null) $$,
                 'P0001', 'app:book_not_found', 'unknown books are rejected');
select throws_ok($$ select api.set_shelf('00000000-0000-0000-0000-00000000a001', 'read',
                                         '00000000-0000-0000-0000-00000000e002') $$,
                 'P0001', 'app:invalid_input', 'an edition of another book is rejected');

-- log_read: starting a read
insert into t select 'started', (api.log_read(null, '00000000-0000-0000-0000-00000000a001', null,
  'in_progress', current_date - 10, null, null, null, false, false)).id;
select is(pg_temp.shelf('reader', '00000000-0000-0000-0000-00000000a001'), 'reading',
          'starting a read shelves the book as reading');
select throws_ok($$ select api.log_read(null, '00000000-0000-0000-0000-00000000a001', null,
  'in_progress', null, null, null, null, false, false) $$,
  'P0001', 'app:read_in_progress', 'only one read in progress per book');

-- finishing it
select is((api.log_read((select id from t where name = 'started'),
  '00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000e001', 'finished',
  current_date - 10, current_date, 4.5, '  A strange, lovely book.  ', true, false)).rating, 4.5,
  'finishing a read keeps the rating');
select is(pg_temp.shelf('reader', '00000000-0000-0000-0000-00000000a001'), 'read',
          '... and moves the shelf to read');
select is((select review from public.reads where id = (select id from t where name = 'started')),
          'A strange, lovely book.', 'reviews are trimmed');
select is((select edition_id from public.shelf_entries
           where user_id = tests.uid('reader') and work_id = '00000000-0000-0000-0000-00000000a001'),
          '00000000-0000-0000-0000-00000000e001'::uuid, 'the shelf remembers the edition');

-- editing without a status change leaves a hand-set shelf alone
select api.set_shelf('00000000-0000-0000-0000-00000000a001', 'want_to_read', null);
select api.log_read((select id from t where name = 'started'),
  '00000000-0000-0000-0000-00000000a001', null, 'finished',
  current_date - 10, current_date, 5, '', false, false);
select is(pg_temp.shelf('reader', '00000000-0000-0000-0000-00000000a001'), 'want_to_read',
          'editing a rating does not override the shelf');
select is((select review from public.reads where id = (select id from t where name = 'started')),
          null, 'an empty review is stored as none');

-- a re-read and a DNF
insert into t select 'reread', (api.log_read(null, '00000000-0000-0000-0000-00000000a001', null,
  'dnf', null, current_date, null, null, false, true)).id;
select is(pg_temp.shelf('reader', '00000000-0000-0000-0000-00000000a001'), 'dnf',
          'a DNF read shelves the book as dnf');
select is((select count(*) from public.reads where user_id = tests.uid('reader'))::int, 2,
          're-reads are separate diary rows');

-- validation the database repeats
select throws_ok($$ select api.log_read(null, '00000000-0000-0000-0000-00000000a002', null,
  'in_progress', null, null, 3, null, false, false) $$,
  'P0001', 'app:invalid_input', 'an unfinished read cannot be rated');
select throws_ok($$ select api.log_read(null, '00000000-0000-0000-0000-00000000a002', null,
  'finished', null, current_date + 5, null, null, false, false) $$,
  'P0001', 'app:invalid_input', 'no future dates');
select throws_ok($$ select api.log_read(null, '00000000-0000-0000-0000-00000000a002', null,
  'finished', current_date, current_date - 1, null, null, false, false) $$,
  'P0001', 'app:invalid_input', 'cannot finish before starting');
select throws_ok($$ select api.log_read(null, '00000000-0000-0000-0000-00000000a002', null,
  'finished', null, null, 4.25, null, false, false) $$,
  '23514', null, 'ratings are half stars (CHECK constraint)');

-- deleting a read keeps the shelf
select api.delete_read((select id from t where name = 'reread'));
select is(pg_temp.shelf('reader', '00000000-0000-0000-0000-00000000a001'), 'dnf',
          'deleting a read does not touch the shelf');

-- other people's reads are out of reach
select tests.act_as('other', 'app_writer');
select throws_ok(format($$ select api.delete_read(%L) $$, (select id from t where name = 'started')),
                 'P0001', 'app:read_not_found', 'cannot delete someone else''s read');
select throws_ok(format($$ select api.log_read(%L, '00000000-0000-0000-0000-00000000a001', null,
  'finished', null, null, 1, null, false, false) $$, (select id from t where name = 'started')),
  'P0001', 'app:read_not_found', 'cannot edit someone else''s read');

-- clients can't call the write API at all
select tests.act_as('reader', 'authenticated');
select throws_ok($$ select api.set_shelf('00000000-0000-0000-0000-00000000a001', 'read', null) $$,
                 '42501', null, 'authenticated cannot call the write API directly');

select * from finish();
rollback;
