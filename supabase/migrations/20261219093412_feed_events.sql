-- Feed events. Written by SECURITY DEFINER triggers on the source tables (M3–M5), never by
-- clients or app_writer directly. Fan-out on read: the home feed queries events from people
-- you follow, and RLS hides private and blocked actors.

create type public.feed_event_type as enum (
  'started_reading', 'finished_read', 'reviewed', 'ranked', 'want_to_read', 'followed'
);

create table public.feed_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles (id) on delete cascade,
  type public.feed_event_type not null,
  work_id uuid references public.works (id) on delete cascade,
  read_id uuid references public.reads (id) on delete cascade,
  subject_user_id uuid references public.profiles (id) on delete cascade,
  -- Snapshot of values that change later (e.g. the score at ranking time).
  payload jsonb not null default '{}'::jsonb check (pg_column_size(payload) <= 4096),
  created_at timestamptz not null default now()
);
create index feed_events_actor_created on public.feed_events (actor_id, created_at desc, id desc);

alter table public.feed_events enable row level security;

create policy "visible per actor privacy" on public.feed_events
  for select to anon, authenticated, app_writer
  using (
    private.can_view_user(actor_id)
    and (subject_user_id is null or not private.is_blocked_between(subject_user_id, (select auth.uid())))
  );

revoke insert, update, delete, truncate on public.feed_events from anon, authenticated;
grant select on public.feed_events to app_writer;
