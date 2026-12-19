-- Catalog: works, editions, authors, series and the external-id dedupe spine.
-- Shared by everyone and readable by anyone. Written only by the book-resolve Edge Function
-- (service role, M2), so there are no write policies here.

create type public.edition_format as enum ('hardcover', 'paperback', 'ebook', 'audiobook', 'other');
create type public.author_role as enum ('author', 'translator', 'editor', 'illustrator', 'narrator');
create type public.external_source as enum ('openlibrary', 'google', 'hardcover', 'isbn');
create type public.external_kind as enum ('work', 'edition', 'author');
create type public.match_confidence as enum ('exact', 'fuzzy');

create table public.works (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 500),
  subtitle text check (char_length(subtitle) <= 500),
  description text check (char_length(description) <= 20000),
  first_published_year smallint check (first_published_year between -3000 and 2100),
  default_cover_id text,
  match_confidence public.match_confidence not null default 'exact',
  metadata_refreshed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index works_title_trgm on public.works using gin (title extensions.gin_trgm_ops);

create table public.editions (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  title text check (char_length(title) <= 500),
  isbn_13 text unique check (isbn_13 ~ '^97[89][0-9]{10}$'),
  isbn_10 text check (isbn_10 ~ '^[0-9]{9}[0-9X]$'),
  publisher text check (char_length(publisher) <= 300),
  published_date text check (char_length(published_date) <= 40),
  page_count integer check (page_count between 1 and 100000),
  format public.edition_format,
  language text check (char_length(language) <= 20),
  cover_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index editions_work_id on public.editions (work_id);

create table public.authors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 300),
  sort_name text check (char_length(sort_name) <= 300),
  bio text check (char_length(bio) <= 20000),
  photo_cover_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index authors_name_trgm on public.authors using gin (name extensions.gin_trgm_ops);

create table public.work_authors (
  work_id uuid not null references public.works (id) on delete cascade,
  author_id uuid not null references public.authors (id) on delete cascade,
  role public.author_role not null default 'author',
  position smallint not null default 0,
  primary key (work_id, author_id, role)
);
create index work_authors_author_id on public.work_authors (author_id);

create table public.series (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 300),
  description text check (char_length(description) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.work_series (
  work_id uuid not null references public.works (id) on delete cascade,
  series_id uuid not null references public.series (id) on delete cascade,
  position numeric(6, 2),
  primary key (work_id, series_id)
);
create index work_series_series_id on public.work_series (series_id);

create table public.book_external_ids (
  id uuid primary key default gen_random_uuid(),
  source public.external_source not null,
  kind public.external_kind not null,
  value text not null check (char_length(value) between 1 and 200),
  work_id uuid references public.works (id) on delete cascade,
  edition_id uuid references public.editions (id) on delete cascade,
  author_id uuid references public.authors (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (source, kind, value),
  check (
    (kind = 'work' and work_id is not null and edition_id is null and author_id is null)
    or (kind = 'edition' and edition_id is not null and author_id is null)
    or (kind = 'author' and author_id is not null and work_id is null and edition_id is null)
  )
);
create index book_external_ids_work_id on public.book_external_ids (work_id);
create index book_external_ids_edition_id on public.book_external_ids (edition_id);
create index book_external_ids_author_id on public.book_external_ids (author_id);

-- updated_at triggers
create trigger set_updated_at before update on public.works
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.editions
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.authors
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.series
  for each row execute function private.set_updated_at();

-- RLS: public read, no client writes.
alter table public.works enable row level security;
alter table public.editions enable row level security;
alter table public.authors enable row level security;
alter table public.work_authors enable row level security;
alter table public.series enable row level security;
alter table public.work_series enable row level security;
alter table public.book_external_ids enable row level security;

create policy "catalog is public" on public.works for select to anon, authenticated, app_writer using (true);
create policy "catalog is public" on public.editions for select to anon, authenticated, app_writer using (true);
create policy "catalog is public" on public.authors for select to anon, authenticated, app_writer using (true);
create policy "catalog is public" on public.work_authors for select to anon, authenticated, app_writer using (true);
create policy "catalog is public" on public.series for select to anon, authenticated, app_writer using (true);
create policy "catalog is public" on public.work_series for select to anon, authenticated, app_writer using (true);
create policy "catalog is public" on public.book_external_ids for select to anon, authenticated, app_writer using (true);

revoke insert, update, delete, truncate on
  public.works, public.editions, public.authors, public.work_authors,
  public.series, public.work_series, public.book_external_ids
  from anon, authenticated;
grant select on
  public.works, public.editions, public.authors, public.work_authors,
  public.series, public.work_series, public.book_external_ids
  to app_writer;
