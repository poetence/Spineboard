-- Your copy's cover: the cover your library shows for a book, to you and to anyone who can see
-- your library (shelves, diary, ranked list, feed, share pages).
--
--   * It's kept apart from shelf_entries.edition_id (the copy you own, which page counts and the
--     log sheet use), so picking a cover for its looks never says which edition you read.
--   * api.set_cover picks an edition's cover, or goes back to the book's default. That is
--     remembered too (cover_default), so a later read doesn't bring back a cover you turned down.
--   * Logging a read of an edition with a cover fills an empty choice; it never replaces one.
--   * public.user_cover_id(row) is a PostgREST computed field on the tables and views that list
--     someone's books: their cover, else the book's default. It runs as the caller, so RLS on
--     shelf_entries decides whose choices show.
--   * Changing a cover doesn't touch updated_at, so it doesn't move the book up its shelf.

alter table public.shelf_entries
  add column cover_edition_id uuid,
  add column cover_default boolean not null default false,
  add foreign key (cover_edition_id, work_id) references public.editions (id, work_id)
    on delete set null (cover_edition_id),
  add constraint cover_choice_is_one_thing check (not (cover_default and cover_edition_id is not null));

-- ---------------------------------------------------------------------------------------------
-- Reads

create function private.chosen_cover(p_user_id uuid, p_work_id uuid) returns text
language sql stable security invoker set search_path = ''
as $$
  select coalesce(
    (select e.cover_id
     from public.shelf_entries s join public.editions e on e.id = s.cover_edition_id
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
-- Shelf timestamps: a status change, or shelving or logging the book again (upsert_shelf)

drop trigger set_updated_at on public.shelf_entries;
create trigger set_updated_at before update on public.shelf_entries
  for each row when (old.status is distinct from new.status)
  execute function private.set_updated_at();

-- ---------------------------------------------------------------------------------------------
-- Writes

-- The edition, if it has a cover to show.
create function private.edition_with_cover(p_edition_id uuid) returns uuid
language sql stable security invoker set search_path = ''
as $$ select id from public.editions where id = p_edition_id and cover_id is not null $$;

create or replace function private.upsert_shelf(
  p_user_id uuid, p_work_id uuid, p_status public.shelf_status, p_edition_id uuid
) returns public.shelf_entries
language sql set search_path = ''
as $$
  insert into public.shelf_entries as s (user_id, work_id, status, edition_id, cover_edition_id)
  values (p_user_id, p_work_id, p_status, p_edition_id, private.edition_with_cover(p_edition_id))
  on conflict (user_id, work_id) do update
    set status = excluded.status,
        edition_id = coalesce(excluded.edition_id, s.edition_id),
        cover_edition_id = case when s.cover_default then null
          else coalesce(s.cover_edition_id, excluded.cover_edition_id) end,
        updated_at = now()
  returning *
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
  if p_edition_id is not null and private.edition_with_cover(p_edition_id) is null then
    perform private.raise_app_error('invalid_input', 'this edition has no cover');
  end if;
  update public.shelf_entries
  set cover_edition_id = p_edition_id, cover_default = (p_edition_id is null)
  where user_id = uid and work_id = p_work_id
  returning * into result;
  if result.user_id is null then perform private.raise_app_error('book_not_shelved'); end if;
  return result;
end;
$$;

revoke all on function private.edition_with_cover(uuid) from public;
grant execute on function private.edition_with_cover(uuid) to app_writer;
revoke all on function api.set_cover(uuid, uuid) from public;
grant execute on function api.set_cover(uuid, uuid) to app_writer;

-- Books already shelved with an edition show its cover.
update public.shelf_entries
set cover_edition_id = private.edition_with_cover(edition_id)
where edition_id is not null;
