-- Your copy's cover: choosing it, what it shows where, who sees it, and what never changes it.
begin;
select plan(30);

select tests.create_member('owner');
select tests.create_member('friend');
select tests.create_member('stranger');
select tests.create_member('hidden', true);

insert into public.works (id, title, default_cover_id) values
  ('00000000-0000-0000-0000-0000000d0001', 'White Nights', 'default-wn'),
  ('00000000-0000-0000-0000-0000000d0002', 'Unshelved', 'default-un');
insert into public.editions (id, work_id, cover_id, page_count) values
  ('00000000-0000-0000-0000-0000000de001', '00000000-0000-0000-0000-0000000d0001', 'penguin', 96),
  ('00000000-0000-0000-0000-0000000de002', '00000000-0000-0000-0000-0000000d0001', null, 600),
  ('00000000-0000-0000-0000-0000000de003', '00000000-0000-0000-0000-0000000d0001', 'vintage', 600),
  ('00000000-0000-0000-0000-0000000de004', '00000000-0000-0000-0000-0000000d0002', 'other', 300);

-- The owner's cover as a given viewer sees it, through each listing.
create function pg_temp.shelf_cover(who text) returns text language sql as $$
  select public.user_cover_id(s) from public.shelf_entries s
  where s.user_id = tests.uid(who) and s.work_id = '00000000-0000-0000-0000-0000000d0001'
$$;
create function pg_temp.shelved_at(who text) returns timestamptz
language sql security definer as $$
  select updated_at from public.shelf_entries
  where user_id = tests.uid(who) and work_id = '00000000-0000-0000-0000-0000000d0001'
$$;
create function pg_temp.events(who text) returns bigint language sql security definer as $$
  select count(*) from public.feed_events where actor_id = tests.uid(who)
$$;
create function pg_temp.stats(who text) returns jsonb language sql security definer as $$
  select public.profile_stats(tests.uid(who), extract(year from current_date - 3)::integer)
$$;
grant execute on function pg_temp.stats(text) to app_writer;
grant execute on function pg_temp.shelf_cover(text) to anon, authenticated, app_writer;
grant execute on function pg_temp.shelved_at(text) to app_writer;
grant execute on function pg_temp.events(text) to app_writer;

-- Choosing --------------------------------------------------------------------------------------
select tests.act_as('owner', 'app_writer');
select throws_ok($$ select api.set_cover('00000000-0000-0000-0000-0000000d0002',
                                         '00000000-0000-0000-0000-0000000de004') $$,
                 'P0001', 'app:book_not_shelved', 'a book must be on a shelf to choose its cover');
select api.log_read(null, '00000000-0000-0000-0000-0000000d0001', null,
  'finished', null, current_date - 3, 4.5, 'Lovely.', false, false);
select is(pg_temp.shelf_cover('owner'), 'default-wn', 'without a choice, the default cover');

-- Backdate the shelf so a timestamp change would show inside this transaction.
select tests.act_as_postgres();
update public.shelf_entries set updated_at = '2020-01-01'
where user_id = tests.uid('owner') and work_id = '00000000-0000-0000-0000-0000000d0001';
create temp table before as select pg_temp.events('owner') as n,
  pg_temp.stats('owner') as stats;
grant select on before to app_writer;
select tests.act_as('owner', 'app_writer');

select is((api.set_cover('00000000-0000-0000-0000-0000000d0001',
                         '00000000-0000-0000-0000-0000000de001')).cover_edition_id,
          '00000000-0000-0000-0000-0000000de001'::uuid, 'choosing an edition sets it');
select is(pg_temp.shelf_cover('owner'), 'penguin', '... and its cover shows');
select is(pg_temp.shelved_at('owner'), '2020-01-01'::timestamptz,
          '... without moving the book up its shelf');
select is(pg_temp.events('owner'), (select n from before), '... or making news');
select is((select edition_id from public.shelf_entries
           where user_id = tests.uid('owner') and work_id = '00000000-0000-0000-0000-0000000d0001'),
          null::uuid, '... or saying it is the copy you own');
select is(pg_temp.stats('owner'),
          (select stats from before), '... or changing your stats');
select throws_ok($$ select api.set_cover('00000000-0000-0000-0000-0000000d0001',
                                         '00000000-0000-0000-0000-0000000de002') $$,
                 'P0001', 'app:invalid_input', 'an edition without a cover is rejected');
select throws_ok($$ select api.set_cover('00000000-0000-0000-0000-0000000d0001',
                                         '00000000-0000-0000-0000-0000000de004') $$,
                 'P0001', 'app:invalid_input', 'an edition of another book is rejected');
select throws_ok($$ select api.set_cover('00000000-0000-0000-0000-0000000dffff', null) $$,
                 'P0001', 'app:book_not_found', 'an unknown book is rejected');

-- What never replaces it ------------------------------------------------------------------------
select api.log_read(null, '00000000-0000-0000-0000-0000000d0001',
  '00000000-0000-0000-0000-0000000de003', 'in_progress', current_date, null, null, null, false, true);
select is(pg_temp.shelf_cover('owner'), 'penguin',
          'logging a read of another edition keeps the chosen cover');
select isnt(pg_temp.shelved_at('owner'), '2020-01-01'::timestamptz,
            '... while a new status still moves the book up');
select api.set_shelf('00000000-0000-0000-0000-0000000d0001', 'read', null);
select is(pg_temp.shelf_cover('owner'), 'penguin', 'changing shelf keeps it too');
select api.set_shelf('00000000-0000-0000-0000-0000000d0001', 'read',
                     '00000000-0000-0000-0000-0000000de003');
select is(pg_temp.shelf_cover('owner'), 'penguin', '... even when given another edition');

-- Re-reading a book already on the Read shelf moves it up, though its status stays the same.
select tests.act_as_postgres();
update public.shelf_entries set updated_at = '2020-01-01'
where user_id = tests.uid('owner') and work_id = '00000000-0000-0000-0000-0000000d0001';
select tests.act_as('owner', 'app_writer');
select api.log_read(null, '00000000-0000-0000-0000-0000000d0001', null,
  'finished', null, current_date, 5, null, false, true);
select isnt(pg_temp.shelved_at('owner'), '2020-01-01'::timestamptz,
            'logging a re-read moves the book up its shelf');

-- Going back to the default is a choice too.
select ok((api.set_cover('00000000-0000-0000-0000-0000000d0001', null)).cover_default,
          'going back to the default is remembered');
select is(pg_temp.shelf_cover('owner'), 'default-wn', '... and the default shows');
select api.log_read(null, '00000000-0000-0000-0000-0000000d0001',
  '00000000-0000-0000-0000-0000000de001', 'finished', null, current_date, 5, null, false, true);
select is(pg_temp.shelf_cover('owner'), 'default-wn', '... even after logging an edition');
select api.set_cover('00000000-0000-0000-0000-0000000d0001', '00000000-0000-0000-0000-0000000de003');
select is(pg_temp.shelf_cover('owner'), 'vintage', '... until you pick another cover');

-- A read's edition fills an empty choice, once it has a cover to show.
select api.set_shelf('00000000-0000-0000-0000-0000000d0001', null, null);
select api.log_read(null, '00000000-0000-0000-0000-0000000d0001',
  '00000000-0000-0000-0000-0000000de002', 'finished', null, current_date, 5, null, false, false);
select is(pg_temp.shelf_cover('owner'), 'default-wn', 'a read of a coverless edition shows the default');
select api.log_read(null, '00000000-0000-0000-0000-0000000d0001',
  '00000000-0000-0000-0000-0000000de001', 'finished', null, current_date, 5, null, false, true);
select is(pg_temp.shelf_cover('owner'), 'penguin', '... and the next edition with a cover becomes yours');

-- Every listing shows it, to anyone who can see the library ---------------------------------------
select tests.act_as_postgres();
insert into public.rankings (user_id, work_id, bucket, position)
values (tests.uid('owner'), '00000000-0000-0000-0000-0000000d0001', 'loved', 0);
insert into public.feed_events (actor_id, type, work_id)
values (tests.uid('owner'), 'want_to_read', '00000000-0000-0000-0000-0000000d0001');
insert into public.follows (follower_id, followee_id, status)
values (tests.uid('friend'), tests.uid('owner'), 'accepted');

select tests.act_as('friend');
select is(pg_temp.shelf_cover('owner'), 'penguin', 'others see it on the shelf');
select is((select public.user_cover_id(r) from public.reads r
           where r.user_id = tests.uid('owner') limit 1), 'penguin', '... in the diary');
select is((select public.user_cover_id(b) from public.ranked_books b
           where b.user_id = tests.uid('owner')), 'penguin', '... in the ranked list');
select is((select public.user_cover_id(e) from public.feed_events e
           where e.actor_id = tests.uid('owner') limit 1), 'penguin', '... in their activity');
select is((select public.user_cover_id(f) from public.home_feed f
           where f.actor_id = tests.uid('owner') limit 1), 'penguin', '... and in the home feed');
select tests.act_as_anon();
select is(pg_temp.shelf_cover('owner'), 'penguin', '... signed out too');

-- A private account's choice stays private.
select tests.act_as('hidden', 'app_writer');
select api.set_shelf('00000000-0000-0000-0000-0000000d0001', 'read',
                     '00000000-0000-0000-0000-0000000de003');
select tests.act_as('stranger');
select is(private.chosen_cover(tests.uid('hidden'), '00000000-0000-0000-0000-0000000d0001'),
          'default-wn', 'a private account''s choice doesn''t show to strangers');

-- Only app_writer can write ------------------------------------------------------------------------
select tests.act_as('owner');
select throws_ok($$ select api.set_cover('00000000-0000-0000-0000-0000000d0001', null) $$,
                 '42501', null, 'authenticated cannot call set_cover directly');

select * from finish();
rollback;
