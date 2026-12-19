begin;
select plan(16);

select tests.create_member('pub');
select tests.create_member('priv', is_private => true);
select tests.create_member('follower');
select tests.create_member('requester');
select tests.create_member('stranger');
select tests.create_member('blocked');

-- Catalog fixtures (as postgres)
insert into public.works (id, title) values
  ('00000000-0000-0000-0000-000000000001', 'Piranesi'),
  ('00000000-0000-0000-0000-000000000002', 'Middlemarch');
insert into public.editions (id, work_id, isbn_13) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000001', '9790000000049'); -- valid but unassigned ISBN

-- Relationships
insert into public.follows (follower_id, followee_id) values (tests.uid('follower'), tests.uid('priv'));
update public.follows set status = 'accepted' where follower_id = tests.uid('follower');
insert into public.follows (follower_id, followee_id) values (tests.uid('requester'), tests.uid('priv'));
insert into public.blocks (blocker_id, blocked_id) values (tests.uid('pub'), tests.uid('blocked'));

-- Content for pub and priv, written through app_writer like the Edge Functions do
select tests.act_as('pub', 'app_writer');
insert into public.reads (user_id, work_id, rating, review)
values (tests.uid('pub'), '00000000-0000-0000-0000-000000000001', 4.5, 'Lovely.');
insert into public.shelf_entries (user_id, work_id, status)
values (tests.uid('pub'), '00000000-0000-0000-0000-000000000001', 'read');
insert into public.rankings (user_id, work_id, bucket, position)
values (tests.uid('pub'), '00000000-0000-0000-0000-000000000001', 'loved', 0);
insert into public.ranking_comparisons (user_id, subject_work_id, opponent_work_id, outcome)
values (tests.uid('pub'), '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'subject_better');

select tests.act_as('priv', 'app_writer');
insert into public.reads (user_id, work_id, rating)
values (tests.uid('priv'), '00000000-0000-0000-0000-000000000002', 3);

select tests.act_as_postgres();
insert into public.feed_events (actor_id, type, work_id)
values (tests.uid('priv'), 'finished_read', '00000000-0000-0000-0000-000000000002'),
       (tests.uid('pub'), 'finished_read', '00000000-0000-0000-0000-000000000001');

-- Public account
select tests.act_as_anon();
select isnt_empty($$ select 1 from public.reads where user_id = tests.uid('pub') $$,
  'anon can see a public account''s reads');
select isnt_empty($$ select 1 from public.rankings where user_id = tests.uid('pub') $$,
  'anon can see a public account''s rankings');
select is_empty($$ select 1 from public.ranking_comparisons $$,
  'comparison logs are never public');
select tests.act_as('blocked');
select is_empty($$ select 1 from public.reads where user_id = tests.uid('pub') $$,
  'a blocked user cannot see the blocker''s reads');
select is_empty($$ select 1 from public.feed_events where actor_id = tests.uid('pub') $$,
  'or their feed events');

-- Private account
select tests.act_as_anon();
select is_empty($$ select 1 from public.reads where user_id = tests.uid('priv') $$,
  'anon cannot see a private account''s reads');
select tests.act_as('stranger');
select is_empty($$ select 1 from public.reads where user_id = tests.uid('priv') $$,
  'strangers cannot see a private account''s reads');
select tests.act_as('requester');
select is_empty($$ select 1 from public.reads where user_id = tests.uid('priv') $$,
  'pending followers cannot see a private account''s reads');
select tests.act_as('follower');
select isnt_empty($$ select 1 from public.reads where user_id = tests.uid('priv') $$,
  'accepted followers can see a private account''s reads');
select isnt_empty($$ select 1 from public.feed_events where actor_id = tests.uid('priv') $$,
  'and their feed events');
select tests.act_as('pub');
select isnt_empty($$ select 1 from public.ranking_comparisons $$,
  'owners can see their own comparison log');

-- Writes
select tests.act_as('stranger', 'app_writer');
select throws_ok(
  $$ insert into public.reads (user_id, work_id) values (tests.uid('pub'), '00000000-0000-0000-0000-000000000002') $$,
  '42501', null, 'you cannot log a read for someone else'
);
select is_empty(
  $$ delete from public.reads where user_id = tests.uid('pub') returning 1 $$,
  'you cannot delete someone else''s reads'
);
select throws_ok(
  $$ insert into public.reads (user_id, work_id, rating) values (tests.uid('stranger'), '00000000-0000-0000-0000-000000000002', 4.3) $$,
  '23514', null, 'ratings must be half stars'
);
select throws_ok(
  $$ insert into public.shelf_entries (user_id, work_id, status, edition_id)
     values (tests.uid('stranger'), '00000000-0000-0000-0000-000000000002', 'read', '00000000-0000-0000-0000-0000000000e1') $$,
  '23503', null, 'an edition must belong to the work it is shelved under'
);
select throws_ok(
  $$ insert into public.feed_events (actor_id, type) values (tests.uid('stranger'), 'followed') $$,
  '42501', null, 'app_writer cannot forge feed events'
);

select * from finish();
rollback;
