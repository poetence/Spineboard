begin;
select plan(4);

select tests.create_member('pub');
select tests.create_member('priv', is_private => true);
select tests.create_member('follower');
select tests.create_member('stranger');

insert into public.follows (follower_id, followee_id) values (tests.uid('pub'), tests.uid('priv'));
insert into public.follows (follower_id, followee_id) values (tests.uid('follower'), tests.uid('priv'));
update public.follows set status = 'accepted' where followee_id = tests.uid('priv');
insert into public.feed_events (actor_id, type, subject_user_id)
values (tests.uid('pub'), 'followed', tests.uid('priv'));

select tests.act_as_anon();
select is_empty(
  $$ select 1 from public.feed_events where subject_user_id = tests.uid('priv') $$,
  'anon cannot see that a public user follows a private account'
);
select tests.act_as('stranger');
select is_empty(
  $$ select 1 from public.feed_events where subject_user_id = tests.uid('priv') $$,
  'strangers cannot see it either'
);
select tests.act_as('follower');
select isnt_empty(
  $$ select 1 from public.feed_events where subject_user_id = tests.uid('priv') $$,
  'accepted followers of the private account can'
);
select tests.act_as('priv');
select isnt_empty(
  $$ select 1 from public.feed_events where subject_user_id = tests.uid('priv') $$,
  'the private account can see events about itself'
);

select * from finish();
rollback;
