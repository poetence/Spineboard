-- Your copy's cover: the edition on your shelf is the cover your library shows, to you and to
-- anyone who can see your library (shelves, diary, ranked list, feed, share pages).
--
--   * api.set_cover picks (or clears, back to the book's default) the edition of a shelved book.
--   * Logging a read with an edition fills the shelf's edition only when you haven't picked one;
--     it never replaces your choice. api.set_shelf with an edition still sets it.
--   * public.user_cover_id(row) is a PostgREST computed field on the tables and views that list
--     someone's books: their chosen edition's cover, else the book's default. It runs as the
--     caller, so RLS on shelf_entries decides whose choices show.
--   * A shelf's updated_at now means when its status last changed, so changing a cover doesn't
--     move the book to the front of a shelf.

-- ---------------------------------------------------------------------------------------------
-- Reads

create function private.chosen_cover(p_user_id uuid, p_work_id uuid) returns text
language sql stable security invoker set search_path = ''
as $$
  select coalesce(
    (select e.cover_id
     from public.shelf_entries s join public.editions e on e.id = s.edition_id
     where s.user_id = p_user_id and s.work_id = p_work_id),
    (select w.default_cover_id from public.works w where w.id = p_work_id)
  )
$$;

create function public.user_cover_id(public.shelf_entries) returns text
language sql stable security invoker set search_path = ''
as $$ select private.chosen_cover($1.user_id, $1.work_id) $$;

create function public.user_cover_id(public.reads) returns text
language sql stable security invoker set search_path = ''
as $$ select private.chosen_cover($1.user_id, $1.work_id) $$;

create function public.user_cover_id(public.ranked_books) returns text
language sql stable security invoker set search_path = ''
as $$ select private.chosen_cover($1.user_id, $1.work_id) $$;

create function public.user_cover_id(public.feed_events) returns text
language sql stable security invoker set search_path = ''
as $$ select private.chosen_cover($1.actor_id, $1.work_id) $$;

create function public.user_cover_id(public.home_feed) returns text
language sql stable security invoker set search_path = ''
as $$ select private.chosen_cover($1.actor_id, $1.work_id) $$;

revoke all on function private.chosen_cover(uuid, uuid) from public;
grant execute on function private.chosen_cover(uuid, uuid)
  to anon, authenticated, app_writer, service_role;
revoke all on function public.user_cover_id(public.shelf_entries) from public;
revoke all on function public.user_cover_id(public.reads) from public;
revoke all on function public.user_cover_id(public.ranked_books) from public;
revoke all on function public.user_cover_id(public.feed_events) from public;
revoke all on function public.user_cover_id(public.home_feed) from public;
grant execute on function public.user_cover_id(public.shelf_entries)
  to anon, authenticated, app_writer, service_role;
grant execute on function public.user_cover_id(public.reads)
  to anon, authenticated, app_writer, service_role;
grant execute on function public.user_cover_id(public.ranked_books)
  to anon, authenticated, app_writer, service_role;
grant execute on function public.user_cover_id(public.feed_events)
  to anon, authenticated, app_writer, service_role;
grant execute on function public.user_cover_id(public.home_feed)
  to anon, authenticated, app_writer, service_role;

-- ---------------------------------------------------------------------------------------------
-- Shelf timestamps follow the status only

drop trigger set_updated_at on public.shelf_entries;
create trigger set_updated_at before update on public.shelf_entries
  for each row when (old.status is distinct from new.status)
  execute function private.set_updated_at();

-- ---------------------------------------------------------------------------------------------
-- Writes

-- A read's edition fills an empty shelf edition; it never replaces one you picked.
create or replace function private.upsert_shelf(
  p_user_id uuid, p_work_id uuid, p_status public.shelf_status, p_edition_id uuid
) returns public.shelf_entries
language sql set search_path = ''
as $$
  insert into public.shelf_entries (user_id, work_id, status, edition_id)
  values (p_user_id, p_work_id, p_status, p_edition_id)
  on conflict (user_id, work_id) do update
    set status = excluded.status,
        edition_id = coalesce(public.shelf_entries.edition_id, excluded.edition_id)
  returning *
$$;

-- Set or clear (p_status null) the caller's shelf status for a book. An edition given here is
-- the caller's choice, so it replaces the current one.
create or replace function api.set_shelf(
  p_work_id uuid, p_status public.shelf_status, p_edition_id uuid
) returns public.shelf_entries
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
  if p_edition_id is not null and result.edition_id is distinct from p_edition_id then
    update public.shelf_entries set edition_id = p_edition_id
    where user_id = uid and work_id = p_work_id
    returning * into result;
  end if;
  return result;
end;
$$;

-- Pick the edition (p_edition_id null: the book's default) whose cover a shelved book shows.
create function api.set_cover(p_work_id uuid, p_edition_id uuid) returns public.shelf_entries
language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := private.uid();
  result public.shelf_entries;
begin
  if uid is null then perform private.raise_app_error('unauthenticated'); end if;
  perform private.check_work_edition(p_work_id, p_edition_id);
  update public.shelf_entries set edition_id = p_edition_id
  where user_id = uid and work_id = p_work_id
  returning * into result;
  if result.user_id is null then perform private.raise_app_error('book_not_shelved'); end if;
  return result;
end;
$$;

revoke all on function api.set_cover(uuid, uuid) from public;
grant execute on function api.set_cover(uuid, uuid) to app_writer;
