-- M7: importing a library from a Goodreads or StoryGraph export (docs/PLAN.md M7).
--
-- The app parses the CSV and sends its rows to the `import` Edge Function, which stores them
-- here, finds each book (catalog, then Open Library) and applies it with api.import_apply.
-- Rules:
--   * An import never changes what you already logged: a book already on a shelf keeps its
--     shelf, and a read that matches one you have (same status and finish date) isn't added.
--   * Imported activity is history, not news: it writes no feed events.
--   * The rows' details (dates, ratings, reviews) are kept only until they're applied.
--   * One running import per person; starting another cancels it.
--   * A row a book source failed on goes to the back of the queue; after three failures it's
--     marked failed, so one bad row can't hold up the rest.

create type public.import_source as enum ('goodreads', 'storygraph');
create type public.import_status as enum ('running', 'done', 'cancelled');
create type public.import_item_status as enum (
  'pending', 'imported', 'already_there', 'not_found', 'failed', 'skipped'
);

create table public.imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  source public.import_source not null,
  status public.import_status not null default 'running',
  total integer not null check (total between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create unique index imports_one_running on public.imports (user_id) where status = 'running';
create index imports_user_created on public.imports (user_id, created_at desc);
create trigger set_updated_at before update on public.imports
  for each row execute function private.set_updated_at();

create table public.import_items (
  import_id uuid not null references public.imports (id) on delete cascade,
  position integer not null check (position between 0 and 4999),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 500),
  author text check (char_length(author) <= 300),
  isbn13 text check (isbn13 ~ '^97[89][0-9]{10}$'),
  -- { shelf, reads: [...] } as checked by the function's Zod schema; null once applied.
  payload jsonb check (pg_column_size(payload) <= 262144),
  status public.import_item_status not null default 'pending',
  -- Times a book source failed while finding this row (see api.import_defer).
  attempts smallint not null default 0 check (attempts between 0 and 3),
  work_id uuid references public.works (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (import_id, position)
);
create index import_items_pending on public.import_items (import_id, attempts, position)
  where status = 'pending';
create index import_items_user_work on public.import_items (user_id, work_id)
  where work_id is not null;
create trigger set_updated_at before update on public.import_items
  for each row execute function private.set_updated_at();

alter table public.imports enable row level security;
alter table public.import_items enable row level security;

-- Only the owner sees their imports. Writes: app_writer, own rows only.
create policy "owner only" on public.imports
  for select to authenticated, app_writer using (user_id = (select auth.uid()));
create policy "owner inserts" on public.imports for insert to app_writer
  with check (user_id = (select auth.uid()));
create policy "owner updates" on public.imports for update to app_writer
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "owner only" on public.import_items
  for select to authenticated, app_writer using (user_id = (select auth.uid()));
create policy "owner inserts" on public.import_items for insert to app_writer
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.imports i
      where i.id = import_id and i.user_id = (select auth.uid())
    )
  );
create policy "owner updates" on public.import_items for update to app_writer
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select on public.imports, public.import_items to anon, authenticated;
revoke insert, update, delete, truncate on public.imports, public.import_items
  from anon, authenticated;
grant select, insert, update on public.imports, public.import_items to app_writer;
grant select, insert, update, delete on public.imports, public.import_items to service_role;

-- ---------------------------------------------------------------------------------------------
-- No feed events for imported activity. api.import_apply sets this for its own transaction.

create function private.importing() returns boolean
language sql stable set search_path = ''
as $$ select coalesce(current_setting('spineboard.importing', true), '') = 'on' $$;

create or replace function private.feed_after_shelf_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  kind public.feed_event_type;
begin
  -- Taking a book off your shelves retracts what its shelf events said.
  if tg_op = 'DELETE' then
    delete from public.feed_events
    where actor_id = old.user_id and work_id = old.work_id
      and type in ('want_to_read', 'started_reading');
    return old;
  end if;
  if private.importing() then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = new.status then
    return new;
  end if;
  kind := case new.status
    when 'reading' then 'started_reading'
    when 'want_to_read' then 'want_to_read'
  end;
  if kind is null then
    return new;
  end if;
  delete from public.feed_events
  where actor_id = new.user_id and work_id = new.work_id and type = kind
    and created_at > now() - interval '24 hours';
  insert into public.feed_events (actor_id, type, work_id)
  values (new.user_id, kind, new.work_id);
  return new;
end;
$$;

create or replace function private.feed_after_read_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was_finished boolean := tg_op = 'UPDATE' and old.status = 'finished';
  had_review boolean := tg_op = 'UPDATE' and coalesce(btrim(old.review), '') <> '';
  has_review boolean := coalesce(btrim(new.review), '') <> '';
begin
  if private.importing() then
    return new;
  end if;
  -- No longer finished (edited to in progress or DNF): it didn't happen, so retract it.
  if was_finished and new.status <> 'finished' then
    delete from public.feed_events
    where read_id = new.id and type in ('finished_read', 'reviewed');
    return new;
  end if;
  if new.status <> 'finished' then
    return new;
  end if;
  if not was_finished then
    -- At most one finished_read per read, however often its status flips.
    delete from public.feed_events where read_id = new.id and type = 'finished_read';
    insert into public.feed_events (actor_id, type, work_id, read_id)
    values (new.user_id, 'finished_read', new.work_id, new.id);
  elsif had_review and not has_review then
    delete from public.feed_events where read_id = new.id and type = 'reviewed';
  elsif not had_review and has_review
    and not exists (
      select 1 from public.feed_events
      where read_id = new.id and type in ('finished_read', 'reviewed')
        and created_at > now() - interval '24 hours'
    ) then
    delete from public.feed_events where read_id = new.id and type = 'reviewed';
    insert into public.feed_events (actor_id, type, work_id, read_id)
    values (new.user_id, 'reviewed', new.work_id, new.id);
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Write API (the `import` Edge Function, as app_writer, after Zod validation).

-- Starts an import of p_total rows, cancelling any running one.
create function api.import_start(p_source public.import_source, p_total integer)
returns public.imports
language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := private.uid();
  result public.imports;
begin
  if uid is null then perform private.raise_app_error('unauthenticated'); end if;
  -- Two starts at once (a double tap) take turns, so the second cancels the first instead of
  -- tripping the one-running-import index.
  perform pg_advisory_xact_lock(hashtextextended('spineboard.import:' || uid::text, 0));
  update public.import_items set status = 'skipped', payload = null
  where user_id = uid and status = 'pending'
    and import_id in (select id from public.imports where user_id = uid and status = 'running');
  update public.imports set status = 'cancelled', finished_at = now()
  where user_id = uid and status = 'running';
  insert into public.imports (user_id, source, total) values (uid, p_source, p_total)
  returning * into result;
  return result;
end;
$$;

-- Raises unless p_import_id is one of the caller's running imports.
create function private.running_import(p_import_id uuid) returns public.imports
language plpgsql stable set search_path = ''
as $$
declare
  result public.imports;
begin
  select * into result from public.imports
  where id = p_import_id and user_id = private.uid();
  if not found then perform private.raise_app_error('import_not_found'); end if;
  if result.status <> 'running' then perform private.raise_app_error('import_finished'); end if;
  return result;
end;
$$;

-- Adds rows: [{ position, title, author, isbn13, payload }]. A row already added (a retried
-- request) is left as it is.
create function api.import_add_items(p_import_id uuid, p_items jsonb) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  imp public.imports := private.running_import(p_import_id);
  added integer;
begin
  if exists (
    select 1 from jsonb_array_elements(p_items) e where (e->>'position')::integer >= imp.total
  ) then
    perform private.raise_app_error('invalid_input', 'position beyond the import''s total');
  end if;
  insert into public.import_items (import_id, position, user_id, title, author, isbn13, payload)
  select p_import_id, (e->>'position')::integer, imp.user_id, e->>'title', e->>'author',
         e->>'isbn13', e->'payload'
  from jsonb_array_elements(p_items) e
  on conflict (import_id, position) do nothing;
  get diagnostics added = row_count;
  return added;
end;
$$;

-- Applies one row to the book p_work_id (null: no match found). Returns the row's outcome.
create function api.import_apply(p_import_id uuid, p_position integer, p_work_id uuid)
returns public.import_item_status
language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := private.uid();
  item public.import_items;
  r jsonb;
  v_status public.read_status;
  v_started date;
  v_finished date;
  added public.read_status[] := '{}';
  changed boolean := false;
  outcome public.import_item_status;
begin
  perform private.running_import(p_import_id);
  select * into item from public.import_items
  where import_id = p_import_id and position = p_position and user_id = uid
  for update;
  if not found then perform private.raise_app_error('import_not_found'); end if;
  if item.status <> 'pending' then return item.status; end if;

  if p_work_id is null then
    update public.import_items set status = 'not_found', payload = null
    where import_id = p_import_id and position = p_position;
    return 'not_found';
  end if;
  perform private.check_work_edition(p_work_id, null);
  perform set_config('spineboard.importing', 'on', true);

  -- The shelf, unless the book is already on one.
  if not exists (
    select 1 from public.shelf_entries where user_id = uid and work_id = p_work_id
  ) then
    insert into public.shelf_entries (user_id, work_id, status)
    values (uid, p_work_id, (item.payload->>'shelf')::public.shelf_status);
    changed := true;
  end if;

  -- Reads you don't already have.
  for r in select * from jsonb_array_elements(coalesce(item.payload->'reads', '[]'::jsonb)) loop
    v_status := (r->>'status')::public.read_status;
    v_started := (r->>'startedOn')::date;
    v_finished := (r->>'finishedOn')::date;
    continue when v_started > current_date + 1 or v_finished > current_date + 1;
    continue when exists (
      select 1 from public.reads
      where user_id = uid and work_id = p_work_id
        and (
          (v_status = 'in_progress' and status = 'in_progress')
          or (status = v_status and finished_on is not distinct from v_finished)
        )
    );
    insert into public.reads (user_id, work_id, status, started_on, finished_on, rating, review,
                              has_spoilers, is_reread)
    values (uid, p_work_id, v_status, v_started, v_finished, (r->>'rating')::numeric,
            nullif(btrim(r->>'review'), ''), coalesce((r->>'hasSpoilers')::boolean, false),
            coalesce((r->>'isReread')::boolean, false));
    added := added || v_status;
    changed := true;
  end loop;

  -- Reads that say more than "want to read" (two rows for one book, say: one edition to-read,
  -- another read) move the shelf on from want_to_read, the one change that loses nothing.
  if cardinality(added) > 0 then
    update public.shelf_entries
    set status = case
      when 'finished' = any(added) then 'read'
      when 'in_progress' = any(added) then 'reading'
      else 'dnf'
    end::public.shelf_status
    where user_id = uid and work_id = p_work_id and status = 'want_to_read';
  end if;

  perform set_config('spineboard.importing', 'off', true);
  outcome := case when changed then 'imported' else 'already_there' end;
  update public.import_items set status = outcome, work_id = p_work_id, payload = null
  where import_id = p_import_id and position = p_position;
  return outcome;
end;
$$;

-- A row that couldn't be applied (an unexpected error): kept out of the way, details dropped.
create function api.import_fail(p_import_id uuid, p_position integer) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  perform private.running_import(p_import_id);
  update public.import_items set status = 'failed', payload = null
  where import_id = p_import_id and position = p_position and user_id = private.uid()
    and status = 'pending';
end;
$$;

-- A book source failed while finding this row: to the back of the queue, or failed after the
-- third time. Returns the row's status.
create function api.import_defer(p_import_id uuid, p_position integer)
returns public.import_item_status
language plpgsql security invoker set search_path = ''
as $$
declare
  result public.import_item_status;
begin
  perform private.running_import(p_import_id);
  update public.import_items
  set attempts = attempts + 1,
      status = case when attempts + 1 >= 3 then 'failed' else status end,
      payload = case when attempts + 1 >= 3 then null else payload end
  where import_id = p_import_id and position = p_position and user_id = private.uid()
    and status = 'pending'
  returning status into result;
  return result;
end;
$$;

-- Ends an import: done once every row is settled, or cancelled (pending rows are skipped).
create function api.import_finish(p_import_id uuid, p_cancel boolean) returns public.imports
language plpgsql security invoker set search_path = ''
as $$
declare
  imp public.imports := private.running_import(p_import_id);
  result public.imports;
begin
  if p_cancel then
    update public.import_items set status = 'skipped', payload = null
    where import_id = imp.id and status = 'pending';
  elsif exists (
    select 1 from public.import_items where import_id = imp.id and status = 'pending'
  ) or (select count(*) from public.import_items where import_id = imp.id) < imp.total then
    perform private.raise_app_error('invalid_input', 'rows are still waiting');
  end if;
  update public.imports
  set status = case when p_cancel then 'cancelled' else 'done' end::public.import_status,
      finished_at = now()
  where id = imp.id
  returning * into result;
  return result;
end;
$$;

revoke all on function private.importing() from public;
revoke all on function private.running_import(uuid) from public;
revoke all on function api.import_start(public.import_source, integer) from public;
revoke all on function api.import_add_items(uuid, jsonb) from public;
revoke all on function api.import_apply(uuid, integer, uuid) from public;
revoke all on function api.import_fail(uuid, integer) from public;
revoke all on function api.import_defer(uuid, integer) from public;
revoke all on function api.import_finish(uuid, boolean) from public;
grant execute on function private.importing() to app_writer;
grant execute on function private.running_import(uuid) to app_writer;
grant execute on function api.import_start(public.import_source, integer) to app_writer;
grant execute on function api.import_add_items(uuid, jsonb) to app_writer;
grant execute on function api.import_apply(uuid, integer, uuid) to app_writer;
grant execute on function api.import_fail(uuid, integer) to app_writer;
grant execute on function api.import_defer(uuid, integer) to app_writer;
grant execute on function api.import_finish(uuid, boolean) to app_writer;
