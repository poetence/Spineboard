-- Profile photos: the bucket's limits, no direct uploads, and a photo path can only point into
-- its owner's folder.
begin;
select plan(13);

select tests.create_member('ana');
select tests.create_member('ben');

select results_eq(
  $$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars' $$,
  $$ values (true, 1048576::bigint, array['image/jpeg', 'image/webp']::text[]) $$,
  'avatars is a public bucket of JPEGs and WebPs up to 1 MB'
);

-- Direct uploads (or edits) are refused for everyone but the service role.
select tests.act_as('ana');
select throws_ok(
  format($$ insert into storage.objects (bucket_id, name) values ('avatars', '%s/x.jpg') $$, tests.uid('ana')),
  '42501', null, 'a signed-in user cannot upload into avatars directly, even into their own folder'
);
select tests.act_as_anon();
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'anon/x.jpg') $$,
  '42501', null, 'nor can a visitor'
);
select tests.act_as_postgres();
insert into storage.objects (bucket_id, name) values
  ('avatars', tests.uid('ana') || '/00000000-0000-0000-0000-0000000aa001.jpg');
select tests.act_as('ben');
select throws_ok($$ delete from storage.objects where bucket_id = 'avatars' $$, '42501', null,
                 'nobody can delete a photo from SQL (Storage refuses direct deletes)');
select lives_ok($$ update storage.objects set name = 'stolen.jpg' where bucket_id = 'avatars' $$,
                'someone else''s update runs...');
select tests.act_as_postgres();
select is(
  (select count(*)::integer from storage.objects
   where bucket_id = 'avatars' and name = tests.uid('ana') || '/00000000-0000-0000-0000-0000000aa001.jpg'),
  1, '... but renames nothing (RLS hides every row from them)'
);

-- The path on the profile.
create function pg_temp.set_avatar(who text, path text) returns void language sql as $$
  update public.profiles set avatar_path = path where id = tests.uid(who)
$$;
select lives_ok(
  format($$ select pg_temp.set_avatar('ana', '%s/00000000-0000-0000-0000-0000000aa001.jpg') $$, tests.uid('ana')),
  'a photo in your own folder is fine'
);
select lives_ok(
  format($$ select pg_temp.set_avatar('ana', '%s/00000000-0000-0000-0000-0000000aa002.webp') $$, tests.uid('ana')),
  'a WebP too'
);
select throws_ok(
  format($$ select pg_temp.set_avatar('ana', '%s/00000000-0000-0000-0000-0000000aa002.png') $$, tests.uid('ana')),
  '23514', null, 'but no other kind of file'
);
select throws_ok(
  format($$ select pg_temp.set_avatar('ben', '%s/00000000-0000-0000-0000-0000000aa001.jpg') $$, tests.uid('ana')),
  '23514', null, 'someone else''s photo is not'
);
select throws_ok(
  format($$ select pg_temp.set_avatar('ana', '%s/../x.jpg') $$, tests.uid('ana')),
  '23514', null, 'nor any path that isn''t <id>/<uuid>.jpg|.webp'
);
select throws_ok(
  $$ select pg_temp.set_avatar('ana', 'https://example.com/a.jpg') $$,
  '23514', null, 'nor a URL'
);
select lives_ok($$ select pg_temp.set_avatar('ana', null) $$, 'and a profile can have no photo');

select * from finish();
rollback;
