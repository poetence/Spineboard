begin;
select plan(17);

select tests.create_member('alice');
select tests.create_member('bob');
select tests.create_member('priv', is_private => true);
select tests.create_member('carol');

-- Following
select tests.act_as('alice', 'app_writer');
insert into public.follows (follower_id, followee_id, status)
values (tests.uid('alice'), tests.uid('bob'), 'pending');
select is(
  (select status::text from public.follows where follower_id = tests.uid('alice') and followee_id = tests.uid('bob')),
  'accepted', 'following a public account is accepted immediately, whatever status the client sends'
);
insert into public.follows (follower_id, followee_id, status)
values (tests.uid('alice'), tests.uid('priv'), 'accepted');
select is(
  (select status::text from public.follows where follower_id = tests.uid('alice') and followee_id = tests.uid('priv')),
  'pending', 'following a private account creates a request'
);
select throws_ok(
  $$ insert into public.follows (follower_id, followee_id) values (tests.uid('bob'), tests.uid('carol')) $$,
  '42501', null, 'you cannot create a follow on someone else''s behalf'
);
select is_empty(
  $$ update public.follows set status = 'accepted'
     where follower_id = tests.uid('alice') and followee_id = tests.uid('priv') returning 1 $$,
  'followers cannot accept their own request'
);

select tests.act_as('priv', 'app_writer');
update public.follows set status = 'accepted'
where follower_id = tests.uid('alice') and followee_id = tests.uid('priv');
select is(
  (select status::text from public.follows where follower_id = tests.uid('alice') and followee_id = tests.uid('priv')),
  'accepted', 'the followee can accept a request'
);

-- Going public accepts pending requests
select tests.act_as('carol', 'app_writer');
select api.update_profile('{"is_private": true}');
select tests.act_as('bob', 'app_writer');
insert into public.follows (follower_id, followee_id) values (tests.uid('bob'), tests.uid('carol'));
select tests.act_as('carol', 'app_writer');
select api.update_profile('{"is_private": false}');
select is(
  (select status::text from public.follows where follower_id = tests.uid('bob') and followee_id = tests.uid('carol')),
  'accepted', 'switching to public accepts pending requests'
);

-- Visibility of follow lists
select tests.act_as_anon();
select isnt_empty(
  $$ select 1 from public.follows where followee_id = tests.uid('bob') $$,
  'accepted follows between visible users are public'
);
select is_empty(
  $$ select 1 from public.follows where followee_id = tests.uid('priv') $$,
  'a private account''s followers are hidden from strangers'
);

-- Blocking
select tests.act_as('bob', 'app_writer');
insert into public.blocks (blocker_id, blocked_id) values (tests.uid('bob'), tests.uid('alice'));
select tests.act_as_postgres();
select is_empty(
  $$ select 1 from public.follows
     where (follower_id = tests.uid('alice') and followee_id = tests.uid('bob'))
        or (follower_id = tests.uid('bob') and followee_id = tests.uid('alice')) $$,
  'blocking removes follows in both directions'
);
select tests.act_as('alice', 'app_writer');
select throws_ok(
  $$ insert into public.follows (follower_id, followee_id) values (tests.uid('alice'), tests.uid('bob')) $$,
  'P0001', 'app:blocked', 'you cannot follow across a block'
);
select tests.act_as('alice');
select is_empty(
  $$ select 1 from public.profiles where id = tests.uid('bob') $$,
  'the blocked user cannot see the blocker''s profile'
);
select is_empty(
  $$ select 1 from public.blocks $$,
  'the blocked user cannot see the block row'
);
select tests.act_as('bob');
select is_empty(
  $$ select 1 from public.profiles where id = tests.uid('alice') $$,
  'the blocker cannot see the blocked profile either'
);
select tests.act_as('carol');
select is_empty(
  $$ select 1 from public.blocks $$,
  'third parties cannot see blocks'
);

-- Mutes
select tests.act_as('carol', 'app_writer');
insert into public.mutes (muter_id, muted_id) values (tests.uid('carol'), tests.uid('alice'));
select tests.act_as('alice');
select is_empty($$ select 1 from public.mutes $$, 'mutes are invisible to the muted user');

-- Reports
select tests.act_as('carol', 'app_writer');
insert into public.reports (reporter_id, target_type, target_id, reason)
values (tests.uid('carol'), 'profile', tests.uid('alice'), 'spam');
select tests.act_as('alice');
select is_empty($$ select 1 from public.reports $$, 'reports are invisible to the reported user');
select tests.act_as('alice', 'app_writer');
select throws_ok(
  $$ insert into public.reports (reporter_id, target_type, target_id, reason)
     values (tests.uid('carol'), 'profile', tests.uid('bob'), 'spam') $$,
  '42501', null, 'you cannot file a report as someone else'
);

select * from finish();
rollback;
