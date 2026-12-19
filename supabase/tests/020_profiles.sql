begin;
select plan(19);

select tests.create_member('alice');
select tests.create_member('bob');
select tests.create_user('newbie');

-- Profile creation
select is(
  (select count(*)::int from public.profiles where id = tests.uid('newbie')), 1,
  'signing up creates a profile row'
);

-- Visibility
select tests.act_as_anon();
select is(
  (select username from public.profiles where id = tests.uid('alice')), 'alice',
  'anon can see an onboarded profile'
);
select is_empty(
  $$ select 1 from public.profiles where id = tests.uid('newbie') $$,
  'profiles without a username are hidden from others'
);
select tests.act_as('newbie');
select isnt_empty(
  $$ select 1 from public.profiles where id = tests.uid('newbie') $$,
  'but visible to their owner'
);

-- Direct writes are impossible for clients
select tests.act_as('alice');
select throws_ok(
  $$ update public.profiles set bio = 'hacked' where id = tests.uid('alice') $$,
  '42501', null, 'authenticated cannot update profiles directly, even their own'
);
select throws_ok(
  $$ select api.update_profile('{"bio": "x"}') $$,
  '42501', null, 'authenticated cannot call the write api'
);

-- Writes through the api as app_writer
select tests.act_as('alice', 'app_writer');
select is(
  (select bio from api.update_profile('{"bio": "  Reads in the bath.  ", "display_name": "Alice"}')),
  'Reads in the bath.', 'update_profile trims and saves fields'
);
select is(
  (select display_name from public.profiles where id = tests.uid('alice')), 'Alice',
  'other fields in the same patch are saved'
);
select is(
  (select display_name from api.update_profile('{"bio": null}')), 'Alice',
  'keys absent from the patch are left alone'
);
select ok(
  (select bio is null from public.profiles where id = tests.uid('alice')),
  'json null clears a field'
);
select is_empty(
  $$ update public.profiles set bio = 'hacked' where id = tests.uid('bob') returning 1 $$,
  'app_writer cannot touch another user''s profile'
);
select throws_ok(
  $$ select api.update_profile('{"username": "bob"}') $$,
  'P0001', 'app:username_taken', 'taken usernames are rejected'
);
select throws_ok(
  $$ select api.update_profile('{"username": "Admin"}') $$,
  'P0001', 'app:username_reserved', 'reserved usernames are rejected, case-insensitively'
);
select throws_ok(
  $$ select api.update_profile('{"username": "no spaces"}') $$,
  'P0001', 'app:invalid_input', 'malformed usernames are rejected by the database too'
);
select throws_ok(
  $$ select api.update_profile('{"role": "admin"}') $$,
  'P0001', 'app:invalid_input', 'unknown fields are rejected'
);

-- Username change rate limit: onboarding is free, then one change per 30 days.
select tests.act_as('newbie', 'app_writer');
select is(
  (select username from api.update_profile('{"username": "NewReader", "confirm_age": true}')),
  'newreader', 'first username is set and lowercased'
);
select is(
  (select username from api.update_profile('{"username": "reader2"}')),
  'reader2', 'the first change after onboarding is allowed'
);
select throws_ok(
  $$ select api.update_profile('{"username": "reader3"}') $$,
  'P0001', 'app:username_change_too_soon', 'a second change within 30 days is rejected'
);

select tests.act_as_postgres();
select ok(
  (select age_confirmed_at is not null from public.profiles where id = tests.uid('newbie')),
  'confirm_age records the confirmation time'
);

select * from finish();
rollback;
