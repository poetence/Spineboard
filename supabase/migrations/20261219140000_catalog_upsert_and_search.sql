-- Catalog writes and search (docs/PLAN.md §2.3). Both are called only by the book-search and
-- book-resolve Edge Functions over their direct database connection; neither is exposed
-- through PostgREST, and no client role can execute them.

-- "The Hobbit: or, There and Back Again!" → "the hobbit or there and back again"
create function private.normalize_title(t text) returns text
language sql immutable parallel safe set search_path = ''
as $$
  select trim(regexp_replace(lower(coalesce(t, '')), '[^[:alnum:]]+', ' ', 'g'))
$$;

-- Insert or refresh one book from a provider payload (shape: BookPayload in
-- supabase/functions/_shared/books/types.ts) and return its work id.
--
-- Finding the existing work, in order:
--   1. a work external id (Open Library work key),
--   2. an edition ISBN-13 or edition external id (OL edition key, Google volume id),
--   3. if allow_fuzzy: same normalized title + same primary author name (flagged 'fuzzy').
-- authority 'primary' (Open Library) overwrites fields and the author list; 'gapfill' (Google)
-- only fills what is missing. One global advisory lock serializes catalog writes, which are
-- rare (only when someone opens a book we don't have yet), so concurrent resolves of the same
-- book can't create two works.
create function private.upsert_book(p jsonb) returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_primary boolean := (p->>'authority') = 'primary';
  w jsonb := p->'work';
  v_work uuid;
  v_fuzzy boolean := false;
  a jsonb;
  e jsonb;
  v_author uuid;
  v_edition uuid;
  v_isbn text;
  v_pos smallint := 0;
begin
  if w is null or coalesce(trim(w->>'title'), '') = '' then
    perform private.raise_app_error('invalid_input');
  end if;

  perform pg_advisory_xact_lock(hashtext('private.upsert_book'));

  -- 1. Work external ids.
  select ext.work_id into v_work
  from jsonb_array_elements(coalesce(w->'external_ids', '[]')) x
  join public.book_external_ids ext
    on ext.kind = 'work'
   and ext.source = (x->>'source')::public.external_source
   and ext.value = x->>'value'
  limit 1;

  -- 2. Edition ISBNs, then edition external ids.
  if v_work is null then
    select ed.work_id into v_work
    from jsonb_array_elements(coalesce(p->'editions', '[]')) x
    join public.editions ed on ed.isbn_13 = x->>'isbn_13'
    limit 1;
  end if;
  if v_work is null then
    select ed.work_id into v_work
    from jsonb_array_elements(coalesce(p->'editions', '[]')) x
    cross join lateral jsonb_array_elements(coalesce(x->'external_ids', '[]')) xi
    join public.book_external_ids ext
      on ext.kind = 'edition'
     and ext.source = (xi->>'source')::public.external_source
     and ext.value = xi->>'value'
    join public.editions ed on ed.id = ext.edition_id
    limit 1;
  end if;

  -- 3. Fuzzy: same title and primary author.
  if v_work is null and coalesce((p->>'allow_fuzzy')::boolean, false)
     and jsonb_array_length(coalesce(p->'authors', '[]')) > 0 then
    select wk.id into v_work
    from public.works wk
    join public.work_authors wa on wa.work_id = wk.id and wa.role = 'author' and wa.position = 0
    join public.authors au on au.id = wa.author_id
    where private.normalize_title(wk.title) = private.normalize_title(w->>'title')
      and lower(au.name) = lower(p->'authors'->0->>'name')
    order by wk.created_at
    limit 1;
    v_fuzzy := v_work is not null;
  end if;

  if v_work is null then
    insert into public.works (title, subtitle, description, first_published_year,
                              default_cover_id, metadata_refreshed_at)
    values (w->>'title', w->>'subtitle', w->>'description',
            (w->>'first_published_year')::smallint, w->>'default_cover_id', now())
    returning id into v_work;
  elsif v_primary then
    update public.works set
      title = w->>'title',
      subtitle = coalesce(w->>'subtitle', subtitle),
      description = coalesce(w->>'description', description),
      first_published_year = coalesce((w->>'first_published_year')::smallint,
                                      first_published_year),
      default_cover_id = coalesce(w->>'default_cover_id', default_cover_id),
      match_confidence = 'exact',
      metadata_refreshed_at = now()
    where id = v_work;
  else
    update public.works set
      subtitle = coalesce(subtitle, w->>'subtitle'),
      description = coalesce(description, w->>'description'),
      first_published_year = coalesce(first_published_year,
                                      (w->>'first_published_year')::smallint),
      default_cover_id = coalesce(default_cover_id, w->>'default_cover_id'),
      match_confidence = case when v_fuzzy then 'fuzzy'::public.match_confidence
                              else match_confidence end,
      metadata_refreshed_at = coalesce(metadata_refreshed_at, now())
    where id = v_work;
  end if;

  insert into public.book_external_ids (source, kind, value, work_id)
  select (x->>'source')::public.external_source, 'work', x->>'value', v_work
  from jsonb_array_elements(coalesce(w->'external_ids', '[]')) x
  on conflict (source, kind, value) do nothing;

  -- Authors: the primary source replaces the list; gap-fill only adds to a work with none.
  if v_primary or not exists (select 1 from public.work_authors where work_id = v_work) then
    if v_primary and jsonb_array_length(coalesce(p->'authors', '[]')) > 0 then
      delete from public.work_authors where work_id = v_work;
    end if;
    for a in select value from jsonb_array_elements(coalesce(p->'authors', '[]')) loop
      v_author := null;
      select ext.author_id into v_author
      from jsonb_array_elements(coalesce(a->'external_ids', '[]')) x
      join public.book_external_ids ext
        on ext.kind = 'author'
       and ext.source = (x->>'source')::public.external_source
       and ext.value = x->>'value'
      limit 1;
      -- Name-only authors (from Google) reuse an existing author with the same name.
      if v_author is null and jsonb_array_length(coalesce(a->'external_ids', '[]')) = 0 then
        select id into v_author from public.authors
        where lower(name) = lower(a->>'name')
        order by created_at
        limit 1;
      end if;
      if v_author is null then
        insert into public.authors (name, bio, photo_cover_id)
        values (a->>'name', a->>'bio', a->>'photo_cover_id')
        returning id into v_author;
      elsif v_primary then
        update public.authors set
          name = a->>'name',
          bio = coalesce(a->>'bio', bio),
          photo_cover_id = coalesce(a->>'photo_cover_id', photo_cover_id)
        where id = v_author;
      end if;
      insert into public.book_external_ids (source, kind, value, author_id)
      select (x->>'source')::public.external_source, 'author', x->>'value', v_author
      from jsonb_array_elements(coalesce(a->'external_ids', '[]')) x
      on conflict (source, kind, value) do nothing;
      insert into public.work_authors (work_id, author_id, role, position)
      values (v_work, v_author, coalesce(a->>'role', 'author')::public.author_role, v_pos)
      on conflict (work_id, author_id, role) do nothing;
      v_pos := v_pos + 1;
    end loop;
  end if;

  -- Editions: match by edition external id, then ISBN-13. An edition already attached to a
  -- different work stays where it is.
  for e in select value from jsonb_array_elements(coalesce(p->'editions', '[]')) loop
    v_edition := null;
    v_isbn := nullif(e->>'isbn_13', '');
    select ext.edition_id into v_edition
    from jsonb_array_elements(coalesce(e->'external_ids', '[]')) x
    join public.book_external_ids ext
      on ext.kind = 'edition'
     and ext.source = (x->>'source')::public.external_source
     and ext.value = x->>'value'
    limit 1;
    if v_edition is null and v_isbn is not null then
      select id into v_edition from public.editions where isbn_13 = v_isbn;
    end if;

    if v_edition is null then
      insert into public.editions (work_id, title, isbn_13, isbn_10, publisher, published_date,
                                   page_count, format, language, cover_id)
      values (v_work, e->>'title', v_isbn, e->>'isbn_10', e->>'publisher', e->>'published_date',
              (e->>'page_count')::integer, (e->>'format')::public.edition_format,
              e->>'language', e->>'cover_id')
      returning id into v_edition;
    elsif v_primary then
      update public.editions ed set
        title = coalesce(e->>'title', ed.title),
        isbn_13 = coalesce(ed.isbn_13, case
          when v_isbn is not null
           and not exists (select 1 from public.editions o where o.isbn_13 = v_isbn)
          then v_isbn end),
        isbn_10 = coalesce(e->>'isbn_10', ed.isbn_10),
        publisher = coalesce(e->>'publisher', ed.publisher),
        published_date = coalesce(e->>'published_date', ed.published_date),
        page_count = coalesce((e->>'page_count')::integer, ed.page_count),
        format = coalesce((e->>'format')::public.edition_format, ed.format),
        language = coalesce(e->>'language', ed.language),
        cover_id = coalesce(e->>'cover_id', ed.cover_id)
      where ed.id = v_edition;
    else
      update public.editions ed set
        isbn_10 = coalesce(ed.isbn_10, e->>'isbn_10'),
        publisher = coalesce(ed.publisher, e->>'publisher'),
        published_date = coalesce(ed.published_date, e->>'published_date'),
        page_count = coalesce(ed.page_count, (e->>'page_count')::integer),
        language = coalesce(ed.language, e->>'language')
      where ed.id = v_edition;
    end if;

    insert into public.book_external_ids (source, kind, value, edition_id)
    select (x->>'source')::public.external_source, 'edition', x->>'value', v_edition
    from jsonb_array_elements(coalesce(e->'external_ids', '[]')) x
    on conflict (source, kind, value) do nothing;
  end loop;

  return v_work;
end;
$$;

-- Catalog search: trigram word similarity on titles and author names (index-backed), plus
-- exact ISBN-13 matches. Returns the Open Library work key so search can drop provider hits
-- we already have.
create function private.search_catalog(q text, lim integer default 20)
returns table (
  work_id uuid,
  title text,
  subtitle text,
  authors text[],
  first_published_year smallint,
  cover_id text,
  openlibrary_id text,
  isbn13s text[],
  score real
)
language sql stable set search_path = ''
as $$
  with candidates as (
    select w.id from public.works w
    where q operator(extensions.<%) w.title
    union
    select wa.work_id from public.authors au
    join public.work_authors wa on wa.author_id = au.id
    where q operator(extensions.<%) au.name
    union
    select ed.work_id from public.editions ed where ed.isbn_13 = q
  )
  select
    w.id,
    w.title,
    w.subtitle,
    coalesce((select array_agg(au.name order by wa.position)
              from public.work_authors wa join public.authors au on au.id = wa.author_id
              where wa.work_id = w.id and wa.role = 'author'), '{}'),
    w.first_published_year,
    w.default_cover_id,
    (select ext.value from public.book_external_ids ext
     where ext.work_id = w.id and ext.kind = 'work' and ext.source = 'openlibrary' limit 1),
    coalesce((select array_agg(ed.isbn_13) from public.editions ed
              where ed.work_id = w.id and ed.isbn_13 is not null), '{}'),
    greatest(
      extensions.word_similarity(q, w.title),
      coalesce((select max(extensions.word_similarity(q, au.name))
                from public.work_authors wa join public.authors au on au.id = wa.author_id
                where wa.work_id = w.id), 0),
      case when exists (select 1 from public.editions ed
                        where ed.work_id = w.id and ed.isbn_13 = q) then 1 else 0 end
    )::real as score
  from candidates c
  join public.works w on w.id = c.id
  order by score desc, w.created_at
  limit lim
$$;

revoke all on function private.normalize_title(text) from public;
revoke all on function private.upsert_book(jsonb) from public;
revoke all on function private.search_catalog(text, integer) from public;

-- A trigram index for title matching already exists (works_title_trgm, authors_name_trgm).
