-- Social write API: follow, unfollow, requests, removing followers, block, mute, the blocked
-- list, reports and the moderation view, and who may call them.
begin;
select plan(44);

select tests.create_member('self');
select tests.create_member('pub');
select tests.create_member('priv', true);
select tests.create_member('other');
select tests.create_user('unfinished');  -- no username yet

create function pg_temp.status(a text, b text) returns text language sql security definer as $$
  select coalesce((select status::text from public.follows
                   where follower_id = tests.uid(a) and followee_id = tests.uid(b)), 'none')
$$;
grant execute on function pg_temp.status(text, text) to app_writer, authenticated;

-- Follow -------------------------------------------------------------------------------------
select tests.act_as('self', 'app_writer');
select is(api.follow(tests.uid('pub')), 'accepted', 'following a public account is immediate');
select is(api.follow(tests.uid('pub')), 'accepted', 'following again changes nothing');
select is(api.follow(tests.uid('priv')), 'pending', 'following a private account sends a request');
select throws_ok($$ select api.follow(tests.uid('self')) $$, 'P0001', 'app:invalid_input',
                 'you cannot follow yourself');
select throws_ok($$ select api.follow(gen_random_uuid()) $$, 'P0001', 'app:profile_not_found',
                 'following someone who does not exist is not found');
select throws_ok($$ select api.follow(tests.uid('unfinished')) $$, 'P0001', 'app:profile_not_found',
                 'nor can you follow someone who has not finished signing up');
select is(api.unfollow(tests.uid('priv')), 'none', 'unfollowing cancels a request');
select is(pg_temp.status('self', 'priv'), 'none', '... and removes it');
select is(api.unfollow(tests.uid('priv')), 'none', 'unfollowing twice is fine');

-- Requests -----------------------------------------------------------------------------------
select api.follow(tests.uid('priv'));
select tests.act_as('other', 'app_writer');
select api.follow(tests.uid('priv'));
select tests.act_as('priv', 'app_writer');
select is(api.respond_to_follow_request(tests.uid('self'), true), 'accepted', 'a private account can accept a request');
select is(pg_temp.status('self', 'priv'), 'accepted', '... which makes it a follow');
select throws_ok($$ select api.respond_to_follow_request(tests.uid('self'), true) $$,
                 'P0001', 'app:follow_request_not_found', 'there is no request left to answer');
select is(api.respond_to_follow_request(tests.uid('other'), false), 'none', 'a request can be declined');
select is(pg_temp.status('other', 'priv'), 'none', '... which removes it');
select is(api.remove_follower(tests.uid('self')), 'none', 'you can remove a follower');
select is(pg_temp.status('self', 'priv'), 'none', '... which ends their follow');
select tests.act_as('self', 'app_writer');
select throws_ok($$ select api.respond_to_follow_request(tests.uid('pub'), true) $$,
                 'P0001', 'app:follow_request_not_found', 'you cannot accept a follow you made yourself');

-- Blocks -------------------------------------------------------------------------------------
select tests.act_as('pub', 'app_writer');
select api.follow(tests.uid('self'));
select tests.act_as('self', 'app_writer');
select is(api.set_block(tests.uid('pub'), true), true, 'you can block someone');
select is(pg_temp.status('self', 'pub') || '/' || pg_temp.status('pub', 'self'), 'none/none',
          'blocking ends follows in both directions');
select is(api.set_block(tests.uid('pub'), true), true, 'blocking twice is fine');
select results_eq($$ select username from api.blocked_accounts() $$, array['pub'],
                  'the blocked list names the people you blocked');
select tests.act_as('pub', 'app_writer');
select throws_ok($$ select api.follow(tests.uid('self')) $$, 'P0001', 'app:profile_not_found',
                 'someone you blocked cannot find you to follow you');
select is_empty($$ select * from api.blocked_accounts() $$, 'the blocked person does not see the block');
select tests.act_as('self', 'app_writer');
select throws_ok($$ select api.follow(tests.uid('pub')) $$, 'P0001', 'app:profile_not_found',
                 'and you cannot follow someone you blocked (their profile is hidden from you too)');
select is(api.set_block(tests.uid('pub'), false), false, 'you can unblock');
select is_empty($$ select * from api.blocked_accounts() $$, '... which empties the list');
select is(pg_temp.status('pub', 'self'), 'none', 'unblocking does not bring follows back');
select throws_ok($$ select api.set_block(tests.uid('self'), true) $$, 'P0001', 'app:invalid_input',
                 'you cannot block yourself');

-- Mutes --------------------------------------------------------------------------------------
select is(api.set_mute(tests.uid('other'), true), true, 'you can mute someone');
select ok(exists (select 1 from public.mutes where muter_id = tests.uid('self') and muted_id = tests.uid('other')),
          '... which records the mute');
select is(api.set_mute(tests.uid('other'), false), false, 'and unmute them');
select throws_ok($$ select api.set_mute(tests.uid('self'), true) $$, 'P0001', 'app:invalid_input',
                 'you cannot mute yourself');

-- Reports ------------------------------------------------------------------------------------
select tests.act_as_postgres();
insert into public.works (id, title) values ('00000000-0000-0000-0000-0000000f0001', 'Report Book');
insert into public.reads (id, user_id, work_id, review) values
  ('00000000-0000-0000-0000-0000000fe001', tests.uid('pub'), '00000000-0000-0000-0000-0000000f0001', 'Mean review'),
  ('00000000-0000-0000-0000-0000000fe002', tests.uid('priv'), '00000000-0000-0000-0000-0000000f0001', 'Hidden review'),
  ('00000000-0000-0000-0000-0000000fe003', tests.uid('self'), '00000000-0000-0000-0000-0000000f0001', 'My review'),
  ('00000000-0000-0000-0000-0000000fe004', tests.uid('pub'), '00000000-0000-0000-0000-0000000f0001', 'Cruel review');
select tests.act_as('self', 'app_writer');
create temp table first_report as
  select api.file_report('profile', tests.uid('other'), 'spam', ' Selling things ') as id;
select is(
  api.file_report('profile', tests.uid('other'), 'harassment', null), (select id from first_report),
  'reporting the same thing again while the first report is open returns the first report'
);
select ok(api.file_report('read', '00000000-0000-0000-0000-0000000fe001', 'spoilers', null) is not null,
          'you can report a review you can see');
select throws_ok($$ select api.file_report('read', '00000000-0000-0000-0000-0000000fe002', 'spam', null) $$,
                 'P0001', 'app:not_found', 'but not one you cannot see');
select throws_ok($$ select api.file_report('read', '00000000-0000-0000-0000-0000000fe003', 'spam', null) $$,
                 'P0001', 'app:invalid_input', 'nor your own');
select tests.act_as('self');
select is((select count(*)::integer from public.reports), 2, 'reporters see their own reports');

-- Moderation view and access -----------------------------------------------------------------
select tests.act_as_postgres();
select results_eq(
  $$ select target_username, reason::text, details from private.open_reports
     where target_type = 'profile' and reporter_username = 'self' $$,
  $$ values ('other'::text, 'spam'::text, 'Selling things'::text) $$,
  'open reports show who and what was reported, with details trimmed'
);
select tests.act_as('self');
select throws_ok($$ select * from private.open_reports $$, '42501', null,
                 'signed-in users cannot read the moderation view');
select throws_ok($$ select api.follow(tests.uid('pub')) $$, '42501', null,
                 'clients cannot call the write API directly');

-- Reporting someone you blocked (block first, report after) --------------------------------------
select tests.act_as('self', 'app_writer');
select api.set_block(tests.uid('pub'), true);
select ok(api.file_report('profile', tests.uid('pub'), 'harassment', null) is not null,
          'you can report someone you blocked, though their profile is hidden from you');
select ok(api.file_report('read', '00000000-0000-0000-0000-0000000fe004', 'harassment', null) is not null,
          '... and their reviews');
select tests.act_as('pub', 'app_writer');
select throws_ok($$ select api.file_report('profile', tests.uid('self'), 'spam', null) $$,
                 'P0001', 'app:not_found', 'the blocked person still cannot find the blocker to report them');
select throws_ok($$ select api.file_report('read', '00000000-0000-0000-0000-0000000fe003', 'spam', null) $$,
                 'P0001', 'app:not_found', '... nor their reviews');

select * from finish();
rollback;
