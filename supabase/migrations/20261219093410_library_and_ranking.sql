-- Library (shelves, reads/diary) and ranking storage. The ranking write logic arrives in M4;
-- this migration only fixes the shape. See docs/PLAN.md §3.3, §3.4 and §4.

create type public.shelf_status as enum ('want_to_read', 'reading', 'read', 'dnf');
create type public.read_status as enum ('in_progress', 'finished', 'dnf');
create type public.rank_bucket as enum ('loved', 'fine', 'disliked');
create type public.comparison_outcome as enum ('subject_better', 'opponent_better', 'too_close');

-- Lets (edition_id, work_id) foreign keys guarantee an edition belongs to the work it's logged under.
alter table public.editions add constraint editions_id_work_id_key unique (id, work_id);

create table public.shelf_entries (
  user_id uuid not null references public.profiles (id) on delete cascade,
  work_id uuid not null references public.works (id) on delete cascade,
  status public.shelf_status not null,
  edition_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, work_id),
  foreign key (edition_id, work_id) references public.editions (id, work_id) on delete set null (edition_id)
);
create index shelf_entries_user_status on public.shelf_entries (user_id, status, updated_at desc);
create index shelf_entries_work on public.shelf_entries (work_id);

create table public.reads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  work_id uuid not null references public.works (id) on delete cascade,
  edition_id uuid,
  status public.read_status not null default 'finished',
  started_on date,
  finished_on date,
  -- Half stars from 0.5 to 5.
  rating numeric(2, 1) check (rating between 0.5 and 5 and rating * 2 = floor(rating * 2)),
  review text check (char_length(review) <= 20000),
  has_spoilers boolean not null default false,
  is_reread boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (started_on is null or finished_on is null or finished_on >= started_on),
  check (status <> 'in_progress' or finished_on is null),
  foreign key (edition_id, work_id) references public.editions (id, work_id) on delete set null (edition_id)
);
create index reads_user_finished on public.reads (user_id, finished_on desc nulls last, created_at desc);
create index reads_work on public.reads (work_id, created_at desc);

-- One ranking entry per (user, work). Position is 0-based within the bucket, best first.
create table public.rankings (
  user_id uuid not null references public.profiles (id) on delete cascade,
  work_id uuid not null references public.works (id) on delete cascade,
  bucket public.rank_bucket not null,
  position integer not null check (position >= 0),
  ranked_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, work_id),
  -- Deferred so a transaction can shift a block of positions before the check runs.
  constraint rankings_unique_position unique (user_id, bucket, position) deferrable initially deferred
);

-- Bumped on every ranking change; the client sends the version it started from (optimistic
-- concurrency for the ranking flow).
create table public.ranking_state (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  version bigint not null default 0
);

create table public.ranking_comparisons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject_work_id uuid not null references public.works (id) on delete cascade,
  opponent_work_id uuid not null references public.works (id) on delete cascade,
  outcome public.comparison_outcome not null,
  created_at timestamptz not null default now(),
  check (subject_work_id <> opponent_work_id)
);
create index ranking_comparisons_user on public.ranking_comparisons (user_id, created_at desc);

create trigger set_updated_at before update on public.shelf_entries
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.reads
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.rankings
  for each row execute function private.set_updated_at();

-- RLS
alter table public.shelf_entries enable row level security;
alter table public.reads enable row level security;
alter table public.rankings enable row level security;
alter table public.ranking_state enable row level security;
alter table public.ranking_comparisons enable row level security;

-- Shelves, reads and rankings follow the owner's visibility (private accounts, blocks).
create policy "visible per owner privacy" on public.shelf_entries
  for select to anon, authenticated, app_writer using (private.can_view_user(user_id));
create policy "visible per owner privacy" on public.reads
  for select to anon, authenticated, app_writer using (private.can_view_user(user_id));
create policy "visible per owner privacy" on public.rankings
  for select to anon, authenticated, app_writer using (private.can_view_user(user_id));

-- Ranking internals are private to the owner.
create policy "owner only" on public.ranking_state
  for select to authenticated, app_writer using (user_id = (select auth.uid()));
create policy "owner only" on public.ranking_comparisons
  for select to authenticated, app_writer using (user_id = (select auth.uid()));

-- Writes: app_writer, own rows only.
create policy "owner inserts" on public.shelf_entries for insert to app_writer
  with check (user_id = (select auth.uid()));
create policy "owner updates" on public.shelf_entries for update to app_writer
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner deletes" on public.shelf_entries for delete to app_writer
  using (user_id = (select auth.uid()));

create policy "owner inserts" on public.reads for insert to app_writer
  with check (user_id = (select auth.uid()));
create policy "owner updates" on public.reads for update to app_writer
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner deletes" on public.reads for delete to app_writer
  using (user_id = (select auth.uid()));

create policy "owner inserts" on public.rankings for insert to app_writer
  with check (user_id = (select auth.uid()));
create policy "owner updates" on public.rankings for update to app_writer
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner deletes" on public.rankings for delete to app_writer
  using (user_id = (select auth.uid()));

create policy "owner inserts" on public.ranking_state for insert to app_writer
  with check (user_id = (select auth.uid()));
create policy "owner updates" on public.ranking_state for update to app_writer
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "owner inserts" on public.ranking_comparisons for insert to app_writer
  with check (user_id = (select auth.uid()));

revoke insert, update, delete, truncate on
  public.shelf_entries, public.reads, public.rankings, public.ranking_state, public.ranking_comparisons
  from anon, authenticated;
grant select, insert, update, delete on public.shelf_entries, public.reads, public.rankings to app_writer;
grant select, insert, update on public.ranking_state to app_writer;
grant select, insert on public.ranking_comparisons to app_writer;
