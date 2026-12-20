-- Ranking write API and the ranked_books view (docs/PLAN.md §4, M4).
--
-- The client runs the binary insertion search against the bucket it loaded and submits the
-- final position once, with its answers and the ranking_state.version it started from.
-- api.rank_insert then, under a row lock on the caller's ranking_state:
--   * rejects a stale version (ranking_conflict → the client reloads and replays its answers),
--   * re-runs the same search over the stored bucket, so the answers must be against the right
--     books and lead to exactly the submitted position (nobody, client bug or API caller, can
--     place a book where their answers don't put it),
--   * moves the book if it was already ranked (re-rank), logs the comparisons and bumps the
--     version.
-- Positions are kept dense (0..n-1 per bucket). The 'ranked' feed event arrives with the feed
-- triggers in M5.

-- Score in tenths for the book at `p_index` (0 = best) of a bucket of `p_size` books.
-- Mirrors scoreTenths in src/ranking/score.ts exactly (integer maths, round half up);
-- supabase/tests/085_ranking_scores.sql checks both against the same generated cases.
create function private.score_tenths(p_bucket public.rank_bucket, p_index integer, p_size integer)
returns integer
language sql immutable strict set search_path = ''
as $$
  select case
    when p_size < 1 or p_index < 0 or p_index >= p_size then null
    else lo + ((2 * (hi - lo)::bigint * (p_size - p_index) + p_size) / (2 * p_size::bigint))::integer
  end
  from (
    select case p_bucket when 'loved' then 70 when 'fine' then 40 else 0 end as lo,
           case p_bucket when 'loved' then 100 when 'fine' then 69 else 39 end as hi
  ) band
$$;

-- Overall rank and score per ranked book. security_invoker, so the rankings RLS (private
-- accounts, blocks) applies to whoever reads it. Scores stay null until the owner has ranked
-- SCORE_VISIBILITY_THRESHOLD (5) books, as in src/ranking/constants.ts.
create view public.ranked_books with (security_invoker = true) as
select
  user_id,
  work_id,
  bucket,
  position,
  ranked_at,
  (row_number() over (partition by user_id order by bucket, position))::integer as overall_rank,
  (count(*) over (partition by user_id, bucket))::integer as bucket_size,
  case when count(*) over (partition by user_id) >= 5 then
    (private.score_tenths(
      bucket,
      (row_number() over (partition by user_id, bucket order by position))::integer - 1,
      (count(*) over (partition by user_id, bucket))::integer
    ) / 10.0)::numeric(3, 1)
  end as score
from public.rankings;

grant select on public.ranked_books to anon, authenticated, app_writer, service_role;
revoke all on function private.score_tenths(public.rank_bucket, integer, integer) from public;
grant execute on function private.score_tenths(public.rank_bucket, integer, integer)
  to anon, authenticated, app_writer, service_role;

-- Renumber a bucket's positions 0..n-1 (in case a work was deleted and left a gap).
create function private.compact_bucket(p_user_id uuid, p_bucket public.rank_bucket) returns integer
language plpgsql set search_path = ''
as $$
declare
  n integer;
begin
  update public.rankings r set position = d.dense
  from (
    select work_id, (row_number() over (order by position) - 1)::integer as dense
    from public.rankings where user_id = p_user_id and bucket = p_bucket
  ) d
  where r.user_id = p_user_id and r.work_id = d.work_id and r.position <> d.dense;
  select count(*) into n from public.rankings where user_id = p_user_id and bucket = p_bucket;
  return n;
end;
$$;

-- Locks the caller's ranking state and checks the version they started from.
create function private.lock_ranking(p_user_id uuid, p_expected_version bigint) returns void
language plpgsql set search_path = ''
as $$
declare
  current_version bigint;
begin
  insert into public.ranking_state (user_id) values (p_user_id) on conflict (user_id) do nothing;
  select version into current_version from public.ranking_state
    where user_id = p_user_id for update;
  if current_version is distinct from p_expected_version then
    perform private.raise_app_error('ranking_conflict');
  end if;
end;
$$;

create function private.bump_ranking_version(p_user_id uuid) returns bigint
language sql set search_path = ''
as $$
  update public.ranking_state set version = version + 1 where user_id = p_user_id
  returning version
$$;

-- Rank (or re-rank) one of the caller's read books. p_comparisons is the ordered answer log:
-- [{"opponent_work_id": uuid, "outcome": "subject_better" | "opponent_better" | "too_close"}].
-- Returns the new ranking version.
create function api.rank_insert(
  p_work_id uuid,
  p_bucket public.rank_bucket,
  p_position integer,
  p_expected_version bigint,
  p_comparisons jsonb
) returns bigint
language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := private.uid();
  previous public.rankings;
  bucket_works uuid[];
  lo integer := 0;
  hi integer;
  pivot integer;
  placed integer;
  c record;
begin
  if uid is null then perform private.raise_app_error('unauthenticated'); end if;
  perform private.lock_ranking(uid, p_expected_version);

  -- You can rank what you've read: a book on the read shelf, one with a finished read, or one
  -- already ranked (a re-read moves the shelf to 'reading', and re-ranking must still work).
  if not exists (
    select 1 from public.shelf_entries
    where user_id = uid and work_id = p_work_id and status = 'read'
  ) and not exists (
    select 1 from public.reads
    where user_id = uid and work_id = p_work_id and status = 'finished'
  ) and not exists (
    select 1 from public.rankings where user_id = uid and work_id = p_work_id
  ) then
    perform private.raise_app_error('book_not_read');
  end if;

  -- Re-rank: take the book out first, closing the gap it leaves.
  delete from public.rankings where user_id = uid and work_id = p_work_id returning * into previous;
  if previous.work_id is not null then
    perform private.compact_bucket(uid, previous.bucket);
  end if;
  perform private.compact_bucket(uid, p_bucket);

  select coalesce(array_agg(work_id order by position), '{}') into bucket_works
  from public.rankings where user_id = uid and bucket = p_bucket;
  hi := cardinality(bucket_works);

  if jsonb_typeof(p_comparisons) is distinct from 'array' then
    perform private.raise_app_error('invalid_input', 'comparisons must be an array');
  end if;

  -- Replay the binary insertion search (src/ranking/search.ts) over the stored bucket.
  for c in
    select ord, (e ->> 'opponent_work_id')::uuid as opponent, (e ->> 'outcome')::public.comparison_outcome as outcome
    from jsonb_array_elements(p_comparisons) with ordinality as x(e, ord)
    order by ord
  loop
    if placed is not null or lo >= hi then
      perform private.raise_app_error('invalid_input', 'more comparisons than the search needs');
    end if;
    pivot := (lo + hi) / 2;
    if c.opponent is distinct from bucket_works[pivot + 1] then
      perform private.raise_app_error('invalid_input', 'comparison against the wrong book');
    end if;
    if c.outcome = 'too_close' then placed := pivot;
    elsif c.outcome = 'subject_better' then hi := pivot;
    else lo := pivot + 1;
    end if;
    insert into public.ranking_comparisons (user_id, subject_work_id, opponent_work_id, outcome)
    values (uid, p_work_id, c.opponent, c.outcome);
  end loop;

  if placed is null then
    if lo < hi then
      perform private.raise_app_error('invalid_input', 'the search is not finished');
    end if;
    placed := lo;
  end if;
  if placed is distinct from p_position then
    perform private.raise_app_error('invalid_input', 'position does not match the answers');
  end if;

  update public.rankings set position = position + 1
    where user_id = uid and bucket = p_bucket and position >= placed;
  insert into public.rankings (user_id, work_id, bucket, position)
    values (uid, p_work_id, p_bucket, placed);

  return private.bump_ranking_version(uid);
end;
$$;

-- Take a book out of the caller's ranking. Returns the new ranking version.
create function api.rank_remove(p_work_id uuid, p_expected_version bigint) returns bigint
language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := private.uid();
  previous public.rankings;
begin
  if uid is null then perform private.raise_app_error('unauthenticated'); end if;
  perform private.lock_ranking(uid, p_expected_version);
  delete from public.rankings where user_id = uid and work_id = p_work_id returning * into previous;
  if previous.work_id is null then perform private.raise_app_error('ranking_not_found'); end if;
  perform private.compact_bucket(uid, previous.bucket);
  return private.bump_ranking_version(uid);
end;
$$;

revoke all on function private.compact_bucket(uuid, public.rank_bucket) from public;
revoke all on function private.lock_ranking(uuid, bigint) from public;
revoke all on function private.bump_ranking_version(uuid) from public;
grant execute on function private.compact_bucket(uuid, public.rank_bucket) to app_writer;
grant execute on function private.lock_ranking(uuid, bigint) to app_writer;
grant execute on function private.bump_ranking_version(uuid) to app_writer;

revoke all on function api.rank_insert(uuid, public.rank_bucket, integer, bigint, jsonb) from public;
revoke all on function api.rank_remove(uuid, bigint) from public;
grant execute on function api.rank_insert(uuid, public.rank_bucket, integer, bigint, jsonb) to app_writer;
grant execute on function api.rank_remove(uuid, bigint) to app_writer;
