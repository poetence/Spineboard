-- Explicit read grants. Hosted projects don't auto-grant new public tables to the Data API
-- roles (auth.auto_expose_new_tables = false), so without these, anon and authenticated got
-- "permission denied" before RLS was even consulted. RLS still decides which rows they see.
-- Writes stay revoked: clients write only through Edge Functions (app_writer).
grant select on
  public.works, public.editions, public.authors, public.work_authors, public.series,
  public.work_series, public.book_external_ids,
  public.profiles, public.follows, public.blocks, public.mutes, public.reports,
  public.shelf_entries, public.reads, public.rankings, public.ranking_state,
  public.ranking_comparisons, public.feed_events
  to anon, authenticated;

-- service_role bypasses RLS but still needs table privileges (catalog writes in M2,
-- moderation in the dashboard).
grant select, insert, update, delete on
  public.works, public.editions, public.authors, public.work_authors, public.series,
  public.work_series, public.book_external_ids,
  public.profiles, public.follows, public.blocks, public.mutes, public.reports,
  public.shelf_entries, public.reads, public.rankings, public.ranking_state,
  public.ranking_comparisons, public.feed_events
  to service_role;
