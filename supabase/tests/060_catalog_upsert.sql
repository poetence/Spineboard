-- Catalog upsert and search: the same book arriving from Open Library, Google and an ISBN
-- lookup must become one work, and clients can't call either function.
begin;
select plan(16);

create temp table ids (name text primary key, id uuid);

-- Made-up books and valid but unassigned 979-0 ISBNs, so the test is independent of
-- whatever the local catalog already holds.
-- "Open Library": work OL990001W by author OL990001A, two editions.
create temp table ol_payload as select $j${
  "authority": "primary", "allow_fuzzy": false,
  "work": {"title": "Zzyx Halls", "subtitle": null, "description": "A house of endless halls.",
           "first_published_year": 2020, "default_cover_id": "10226290",
           "external_ids": [{"source": "openlibrary", "value": "OL990001W"}]},
  "authors": [{"name": "Testa Clarkeson", "bio": "Author.", "photo_cover_id": "7284260",
               "role": "author", "external_ids": [{"source": "openlibrary", "value": "OL990001A"}]}],
  "editions": [
    {"title": "Zzyx Halls", "isbn_13": "9790000000018", "isbn_10": null, "publisher": "Bloomsbury",
     "published_date": "2020", "page_count": 272, "format": "hardcover", "language": "eng",
     "cover_id": "15215371", "external_ids": [{"source": "openlibrary", "value": "OL990001M"}]},
    {"title": "Zzyx Halls", "isbn_13": "9790000000025", "isbn_10": null, "publisher": "Bloomsbury",
     "published_date": "2021", "page_count": null, "format": "ebook", "language": "eng",
     "cover_id": null, "external_ids": [{"source": "openlibrary", "value": "OL990002M"}]}
  ]}$j$::jsonb as p;

-- Google: a volume with one of the same ISBNs, a different title casing and no description.
create temp table google_same_isbn as select $j${
  "authority": "gapfill", "allow_fuzzy": true,
  "work": {"title": "ZZYX HALLS", "subtitle": "A Novel", "description": null,
           "first_published_year": 2020, "default_cover_id": null, "external_ids": []},
  "authors": [{"name": "Testa Clarkeson", "bio": null, "photo_cover_id": null, "role": "author",
               "external_ids": []}],
  "editions": [{"title": "ZZYX HALLS", "isbn_13": "9790000000018", "isbn_10": null,
                "publisher": null, "published_date": "2020-09-15", "page_count": 245,
                "format": null, "language": "en", "cover_id": null,
                "external_ids": [{"source": "google", "value": "gvolTestA"}]}]}$j$::jsonb as p;

-- Google: a paperback ISBN we've never seen, same title and author → fuzzy match.
create temp table google_new_isbn as select $j${
  "authority": "gapfill", "allow_fuzzy": true,
  "work": {"title": "Zzyx Halls!", "subtitle": null, "description": null,
           "first_published_year": 2021, "default_cover_id": null, "external_ids": []},
  "authors": [{"name": "testa clarkeson", "bio": null, "photo_cover_id": null, "role": "author",
               "external_ids": []}],
  "editions": [{"title": "Zzyx Halls", "isbn_13": "9790000000032", "isbn_10": null,
                "publisher": "Bloomsbury", "published_date": "2021", "page_count": 288,
                "format": null, "language": "en", "cover_id": null,
                "external_ids": [{"source": "google", "value": "gvolTestB"}]}]}$j$::jsonb as p;

insert into ids select 'ol', private.upsert_book(p) from ol_payload;

select is((select count(*) from public.works where private.normalize_title(title) = 'zzyx halls')::int, 1,
          'OL payload creates one work');
select is((select count(*) from public.editions where work_id = (select id from ids where name = 'ol'))::int,
          2, '... with two editions');

insert into ids select 'google', private.upsert_book(p) from google_same_isbn;
select is((select id from ids where name = 'google'), (select id from ids where name = 'ol'),
          'a Google volume sharing an ISBN resolves to the same work');
select is((select title from public.works where id = (select id from ids where name = 'ol')), 'Zzyx Halls',
          'gap-fill does not overwrite the title');
select is((select subtitle from public.works where id = (select id from ids where name = 'ol')), 'A Novel',
          'gap-fill fills a missing subtitle');
select is((select count(*) from public.authors where lower(name) = 'testa clarkeson')::int, 1,
          'no duplicate author');
select is((select page_count from public.editions where isbn_13 = '9790000000018'), 272,
          'gap-fill does not overwrite edition facts');
select ok(exists (select 1 from public.book_external_ids where source = 'google'
                  and value = 'gvolTestA'), 'the Google volume id is remembered');

insert into ids select 'fuzzy', private.upsert_book(p) from google_new_isbn;
select is((select id from ids where name = 'fuzzy'), (select id from ids where name = 'ol'),
          'an unseen ISBN with the same title + author attaches to the same work');
select is((select match_confidence::text from public.works where id = (select id from ids where name = 'ol')),
          'fuzzy', '... and flags it fuzzy');
select is((select count(*) from public.editions where work_id = (select id from ids where name = 'ol'))::int,
          3, '... adding its edition');

-- Re-resolving from Open Library is idempotent and restores exact confidence.
insert into ids select 'ol_again', private.upsert_book(p) from ol_payload;
select is((select count(*) from public.works where private.normalize_title(title) = 'zzyx halls')::int, 1,
          're-resolving does not duplicate');
select is((select match_confidence::text from public.works where id = (select id from ids where name = 'ol')),
          'exact',
          'the primary source marks the work exact');

select ok((select id from ids where name = 'ol') in (select work_id from private.search_catalog('zzyx halls')),
          'search finds the work by title');
select is((select work_id from private.search_catalog('testa clarkeson') limit 1),
          (select id from ids where name = 'ol'), 'search finds it by author');

-- Clients have no way in.
set local role authenticated;
select throws_ok($$ select private.upsert_book('{}'::jsonb) $$, '42501', null,
                 'authenticated cannot call upsert_book');
reset role;

select * from finish();
rollback;
