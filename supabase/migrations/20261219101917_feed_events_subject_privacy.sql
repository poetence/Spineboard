-- Feed events that name a second user (e.g. "A followed B") must respect B's privacy too,
-- matching the follows select policy. Otherwise a public user's "followed" event would reveal
-- that they follow a private account.
drop policy "visible per actor privacy" on public.feed_events;

create policy "visible per actor and subject privacy" on public.feed_events
  for select to anon, authenticated, app_writer
  using (
    private.can_view_user(actor_id)
    and (subject_user_id is null or private.can_view_user(subject_user_id))
  );
