-- Shelves and reads write API (docs/PLAN.md M3). Called by the set-shelf, log-read and
-- delete-read Edge Functions as app_writer, after Zod validation.
--
-- Shelf/read consistency:
--   * Logging a new read sets the shelf from its status: in_progress → reading,
--     finished → read, dnf → dnf.
--   * Editing a read changes the shelf only when its status changes, so fixing the rating of
--     an old read never overrides what someone is doing now.
--   * Deleting a read, or changing the shelf by hand, never touches the diary.
--   * At most one in-progress read per book per person.

create unique index reads_one_in_progress on public.reads (user_id, work_id)
  where status = 'in_progress';

create function private.shelf_for_read(s public.read_status) returns public.shelf_status
language sql immutable set search_path = ''
as $$
  select case s
    when 'in_progress' then 'reading'::public.shelf_status
    when 'finished' then 'read'::public.shelf_status
    else 'dnf'::public.shelf_status
  end
$$;

-- Raises unless the work exists and the edition (if any) belongs to it.
create function private.check_work_edition(p_work_id uuid, p_edition_id uuid) returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not exists (select 1 from public.works where id = p_work_id) then
    perform private.raise_app_error('book_not_found');
  end if;
  if p_edition_id is not null and not exists (
    select 1 from public.editions where id = p_edition_id and work_id = p_work_id
  ) then
    perform private.raise_app_error('invalid_input', 'edition does not belong to this book');
  end if;
end;
$$;

create function private.upsert_shelf(
  p_user_id uuid, p_work_id uuid, p_status public.shelf_status, p_edition_id uuid
) returns public.shelf_entries
language sql set search_path = ''
as $$
  insert into public.shelf_entries (user_id, work_id, status, edition_id)
  values (p_user_id, p_work_id, p_status, p_edition_id)
  on conflict (user_id, work_id) do update
    set status = excluded.status,
        edition_id = coalesce(excluded.edition_id, public.shelf_entries.edition_id)
  returning *
$$;

-- Set or clear (p_status null) the caller's shelf status for a book.
create function api.set_shelf(p_work_id uuid, p_status public.shelf_status, p_edition_id uuid)
returns public.shelf_entries
language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := private.uid();
  result public.shelf_entries;
begin
  if uid is null then perform private.raise_app_error('unauthenticated'); end if;
  perform private.check_work_edition(p_work_id, p_edition_id);
  if p_status is null then
    delete from public.shelf_entries where user_id = uid and work_id = p_work_id;
    return null;
  end if;
  result := private.upsert_shelf(uid, p_work_id, p_status, p_edition_id);
  return result;
end;
$$;

-- Create (p_read_id null) or update one of the caller's reads.
create function api.log_read(
  p_read_id uuid,
  p_work_id uuid,
  p_edition_id uuid,
  p_status public.read_status,
  p_started_on date,
  p_finished_on date,
  p_rating numeric,
  p_review text,
  p_has_spoilers boolean,
  p_is_reread boolean
) returns public.reads
language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := private.uid();
  existing public.reads;
  result public.reads;
  v_review text := nullif(trim(p_review), '');
begin
  if uid is null then perform private.raise_app_error('unauthenticated'); end if;
  perform private.check_work_edition(p_work_id, p_edition_id);

  -- Rules that Zod also checks, repeated here because the database is the last word.
  if p_status = 'in_progress' and (p_finished_on is not null or p_rating is not null) then
    perform private.raise_app_error('invalid_input', 'an unfinished read has no end date or rating');
  end if;
  if p_started_on > current_date + 1 or p_finished_on > current_date + 1 then
    perform private.raise_app_error('invalid_input', 'dates cannot be in the future');
  end if;
  if p_started_on is not null and p_finished_on is not null and p_finished_on < p_started_on then
    perform private.raise_app_error('invalid_input', 'finished before it started');
  end if;

  if p_read_id is not null then
    select * into existing from public.reads where id = p_read_id and user_id = uid for update;
    if not found then perform private.raise_app_error('read_not_found'); end if;
    if existing.work_id <> p_work_id then
      perform private.raise_app_error('invalid_input', 'a read cannot move to another book');
    end if;
  end if;

  if p_status = 'in_progress' and exists (
    select 1 from public.reads
    where user_id = uid and work_id = p_work_id and status = 'in_progress'
      and id is distinct from p_read_id
  ) then
    perform private.raise_app_error('read_in_progress');
  end if;

  if p_read_id is null then
    insert into public.reads (user_id, work_id, edition_id, status, started_on, finished_on,
                              rating, review, has_spoilers, is_reread)
    values (uid, p_work_id, p_edition_id, p_status, p_started_on, p_finished_on,
            p_rating, v_review, coalesce(p_has_spoilers, false), coalesce(p_is_reread, false))
    returning * into result;
  else
    update public.reads set
      edition_id = p_edition_id,
      status = p_status,
      started_on = p_started_on,
      finished_on = p_finished_on,
      rating = p_rating,
      review = v_review,
      has_spoilers = coalesce(p_has_spoilers, false),
      is_reread = coalesce(p_is_reread, false)
    where id = p_read_id
    returning * into result;
  end if;

  if existing.id is null or existing.status <> p_status then
    perform private.upsert_shelf(uid, p_work_id, private.shelf_for_read(p_status), p_edition_id);
  end if;
  return result;
end;
$$;

create function api.delete_read(p_read_id uuid) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := private.uid();
begin
  if uid is null then perform private.raise_app_error('unauthenticated'); end if;
  delete from public.reads where id = p_read_id and user_id = uid;
  if not found then perform private.raise_app_error('read_not_found'); end if;
end;
$$;

revoke all on function private.shelf_for_read(public.read_status) from public;
revoke all on function private.check_work_edition(uuid, uuid) from public;
revoke all on function private.upsert_shelf(uuid, uuid, public.shelf_status, uuid) from public;
grant execute on function private.shelf_for_read(public.read_status) to app_writer;
grant execute on function private.check_work_edition(uuid, uuid) to app_writer;
grant execute on function private.upsert_shelf(uuid, uuid, public.shelf_status, uuid) to app_writer;

revoke all on function api.set_shelf(uuid, public.shelf_status, uuid) from public;
revoke all on function api.log_read(uuid, uuid, uuid, public.read_status, date, date, numeric, text, boolean, boolean) from public;
revoke all on function api.delete_read(uuid) from public;
grant execute on function api.set_shelf(uuid, public.shelf_status, uuid) to app_writer;
grant execute on function api.log_read(uuid, uuid, uuid, public.read_status, date, date, numeric, text, boolean, boolean) to app_writer;
grant execute on function api.delete_read(uuid) to app_writer;
