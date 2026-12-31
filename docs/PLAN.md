# Spineboard plan

Status: **approved; M1 complete** (see §11). Decisions are in §9 and open questions in §10.

## 1. Stack decisions and the few deviations

I'm taking the proposed stack as-is, with three small choices that need your sign-off:

| Choice                 | Proposal                                               | Why                                                                                                                                                                                                                                    |
| ---------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Test runner            | **Jest (jest-expo)**, not Vitest                       | Vitest + React Native needs fragile transforms. jest-expo is the supported path. Pure logic tests run fine under Jest too, so one runner covers everything.                                                                            |
| Repo shape             | **Single package**, not a monorepo                     | One app, plus `supabase/`. Zod schemas live in `supabase/functions/_shared/schemas/`, and the app imports them via a path alias, so Deno and Metro share one source. I'll verify this works in M1 and fall back to a copy step if not. |
| Server-side validation | **Writes go through Edge Functions** (details in §2.4) | This is the only way to make "Zod server-side" true with Supabase, because PostgREST writes bypass any TypeScript.                                                                                                                     |

## 2. Architecture

### 2.1 Clients

An Expo Router app targets iOS, Android and web. Public pages (profiles, book pages, reviews) get shareable URLs from day one. Web runs as a single-page app for now. In M5 we switch to Expo Router's server output so shared links render real Open Graph previews (cover image + title), which matters for a cover-forward social app.

### 2.2 Auth

- Supabase Auth with email/password, Apple and Google.
- Native Apple sign-in uses `expo-apple-authentication` → `signInWithIdToken`. Google (and Apple on Android/web) uses Supabase's OAuth flow with PKCE: a full-page redirect on web, and an `expo-web-browser` auth session on native. That avoids a native Google Sign-In dependency. Providers only show when listed in `EXPO_PUBLIC_AUTH_PROVIDERS`.
- Sessions persist in the Supabase JS client with `expo-secure-store`, using the documented large-value workaround (an AES key in SecureStore, the encrypted session in AsyncStorage). Web uses the default localStorage.
- A `profiles` row is created by a trigger on `auth.users` insert. The user picks a username in onboarding.
- Account deletion is in-app, as App Store guideline 5.1.1(v) requires. It's an Edge Function that deletes the auth user, and the deletion cascades.

### 2.3 Book metadata pipeline

API research summary:

- **Open Library**: free, open data, no key. Rate limit is 1 req/s anonymous and 3 req/s with an identifying `User-Agent` (app name + contact). It has a real **work → edition** model. → **Primary source and canonical IDs.**
- **Google Books**: needs an API key (server-side only), with better search relevance and descriptions. Its terms reportedly restrict caching beyond HTTP cache headers and **prohibit charging users without a separate agreement**. → **Search gap-fill only, and we don't persist its descriptions.** See Q4.
- **Hardcover**: GraphQL API (`api.hardcover.app/v1/graphql`), still described as beta. Tokens are tied to a personal account, and community docs cite 60 req/min. I couldn't find official terms that allow use inside another commercial book app, and Hardcover is a direct competitor. → **Not used until we have written permission.** See Q4.

Flow:

1. `book-search` Edge Function. It searches our own catalog first (Postgres full-text + `pg_trgm` on title/author). If results are thin, it queries Open Library (and Google Books for gap-fill), normalizes the results, and returns them. Search results are **not** persisted.
2. `book-resolve` Edge Function. It runs when a user opens a result or acts on it (shelves, logs). It fetches full metadata, dedupes, upserts `works`/`editions`/`authors`/`series`, and returns our `work_id`. The catalog only grows with books people actually touch.
3. **Edition dedupe**: every ISBN is normalized to ISBN-13, and checksums are validated (a pure function with unit tests). `book_external_ids (source, kind, value)` is unique, so a second lookup of any known ID or ISBN hits our row. Google volumes map to works via ISBN → Open Library edition → OL work. As a fallback, they match on normalized title + primary author, flagged `match_confidence = 'fuzzy'`. An admin `merge_works(from, to)` SQL function repoints all references when duplicates slip through.
4. **Covers**: we store the Open Library cover ID and render via `covers.openlibrary.org` with `expo-image` disk caching. We don't copy covers into Storage yet (see Q5).
5. Metadata refreshes lazily when `metadata_refreshed_at` is older than 30 days and someone opens the book.

### 2.4 Write path and validation

- **Reads**: the client queries Postgres directly through PostgREST, and RLS governs everything.
- **Writes**: the client calls Edge Functions (`log-read`, `set-shelf`, `rank-insert`, `follow`, `report`, …). Each one verifies the JWT, parses the body with the shared Zod schema, then calls a Postgres function with the user's JWT, so **RLS still applies**.
- _As built in M1_: the Edge Function opens a direct Postgres transaction, sets the verified claims and `set local role app_writer`, then calls a `SECURITY INVOKER` function in the unexposed `api` schema. RLS write policies are granted to `app_writer` and check `auth.uid()`. Direct `insert/update/delete` is **revoked from `anon` and `authenticated`** (a pgTAP test enforces it), so the client can't skip the Edge Function and its Zod check.
- DB `CHECK` constraints are the last line of defense (rating range, text lengths, enum values).
- _Files (since M6)_: profile photos are the one write that doesn't pass its bytes through a function. The `avatar` function picks the path (`<user id>/<random uuid>.jpg|.webp` in the public `avatars` bucket) and returns a signed upload URL for exactly that path. The client uploads to it, then calls `avatar` again, which checks the file (in the caller's folder, a JPEG or WebP whose bytes match its name, at most 1 MB) before recording it. Uploads that never become a photo are capped (three in flight at once) and deleted once they are ten minutes old, so the bucket can't be used to host other files. No Storage policy lets `anon` or `authenticated` write, and a `CHECK` keeps `profiles.avatar_path` inside its owner's folder.
- _Long-running writes (since M7)_: a library import can be thousands of books, each needing a catalog lookup, so the app drives it in steps instead of one request: `import` `start` (cancels any running import), `add` (rows in batches of 200), `process` (finds and applies waiting rows for about 20 s, then reports progress), and `cancel`. Each row is applied in its own transaction by `api.import_apply`, so a closed app or a failed request loses nothing, and the import can be continued from the import screen.

### 2.5 Feed

Fan-out on read. `feed_events` is written by DB triggers (finished a read, posted a review, ranked a book, started reading, followed someone). The home feed is one keyset-paginated query: events from people I follow (accepted) plus my own, minus mutes. RLS removes blocked and private content. Index on `(actor_id, created_at desc)`. Imported history (M7) writes no events: `api.import_apply` sets a transaction-local flag the shelf and read triggers check, so importing a library doesn't flood friends' feeds. This holds up to tens of thousands of users. Fan-out on write comes later if needed.

## 3. Data model

Conventions: `uuid` PKs, `created_at`/`updated_at timestamptz`, and **RLS on every table**. "Visible to viewer" means the helper `can_view_user(owner_id)`, defined as: owner is me, OR (no block in either direction AND (owner is public OR I'm an accepted follower)).

### 3.1 Catalog (shared; writes only via `book-resolve`)

| Table               | Key columns                                                                                                                                                                             | Notes                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `works`             | id, title, subtitle, description, first_published_year, default_cover_id, `metadata_refreshed_at`, `match_confidence`                                                                   | The abstract book. Readable by anyone.            |
| `editions`          | id, work_id → works, title, isbn_13 (unique, nullable), isbn_10, publisher, published_date, page_count, format enum (hardcover, paperback, ebook, audiobook, other), language, cover_id | One work → many editions.                         |
| `authors`           | id, name, sort_name, bio, photo_cover_id                                                                                                                                                |                                                   |
| `work_authors`      | work_id, author_id, role enum (author, translator, editor, illustrator), position                                                                                                       | Ordered. Role covers translators.                 |
| `series`            | id, name, description                                                                                                                                                                   |                                                   |
| `work_series`       | work_id, series_id, position numeric                                                                                                                                                    | Many-to-many. `numeric` allows 2.5 novellas.      |
| `book_external_ids` | source enum (openlibrary, google, hardcover, isbn), kind enum (work, edition, author), value, work_id/edition_id/author_id                                                              | Unique `(source, kind, value)`. The dedupe spine. |

### 3.2 People and safety

| Table      | Key columns                                                                                                                                            | Notes                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `profiles` | id = auth.users.id, username citext unique, display_name, bio, avatar_path, is_private bool default false                                              | Basic profile is visible unless blocked. Content is gated by `can_view_user`.                              |
| `follows`  | follower_id, followee_id, status enum (pending, accepted), PK both                                                                                     | Following a private account creates `pending`. A trigger auto-accepts for public accounts.                 |
| `blocks`   | blocker_id, blocked_id                                                                                                                                 | Blocking also deletes follows in both directions (trigger). Only the blocker can see their own block rows. |
| `mutes`    | muter_id, muted_id                                                                                                                                     | Only the muter sees them. Hides from feed and notifications.                                               |
| `reports`  | id, reporter_id, target_type enum (profile, read, comment, list), target_id, reason enum, details, status enum (open, actioned, dismissed), created_at | Reporters can insert and see their own. Triage via the dashboard/service role (Q7).                        |

### 3.3 Library

| Table           | Key columns                                                                                                                                                                                                                                       | Notes                                                                                                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shelf_entries` | user_id, work_id, status enum (want_to_read, reading, read, dnf), edition_id null, cover_edition_id null, cover_default bool, updated_at                                                                                                          | Unique `(user_id, work_id)`: one current status per book. `edition_id` is your copy; `cover_edition_id` and `cover_default` are the cover your library shows (below). `updated_at` changes when you shelve or log the book, not when you change its cover. |
| `reads`         | id, user_id, work_id, edition_id null, started_on date null, finished_on date null, rating numeric(2,1) null (CHECK 0.5–5, step 0.5), review text null (≤ 20k chars), has_spoilers bool, is_reread bool, status enum (finished, dnf, in_progress) | One row per reading of a book, which is the diary. Re-reads are just more rows. Logging a finished read sets the shelf to `read` (in the same function).                                                                                                   |

**Your copy's cover** (after M7): one per book, the shelf's `cover_edition_id`. It's separate from `edition_id` (the copy you own), so a cover picked for its looks never changes your page counts or which edition a read records. Choose it on the book page (`set-cover`, which needs the book on a shelf; null goes back to the default, remembered as `cover_default`). A read's edition fills it only when nothing was chosen and the edition has a cover, so logging never replaces your choice. Everything that lists someone's books selects `cover:user_cover_id`, a PostgREST computed field on `shelf_entries`, `reads`, `ranked_books`, `feed_events` and `home_feed` that returns the owner's chosen cover, else the book's default. It runs as the caller, so it shows to exactly the people who can see that library. Only covers of real editions in the catalog can be chosen: no uploads.

Imports (M7), owner-only to read: `imports` (id, user_id, source enum goodreads/storygraph, status enum running/done/cancelled, total ≤ 5000; one running per person) and `import_items` (import_id + position, title, author, isbn13, payload jsonb, status enum pending/imported/already_there/not_found/failed/skipped, work_id). `payload` holds the row's shelf and reads until it's applied, then it's cleared; what stays is the title and author, so books we couldn't find can be searched for later. Applying never changes what you logged: a book already on a shelf keeps its shelf (except that new reads move it on from want to read, which loses nothing), and a read matching one you have (same status and finish date; any in-progress read) isn't added. `attempts` counts book-source failures for a row: it goes to the back of the queue and fails on the third.

### 3.4 Ranking (see §4)

| Table                 | Key columns                                                                                                           | Notes                                                                                                                             |
| --------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `rankings`            | user_id, work_id, bucket enum (loved, fine, disliked), position int, ranked_at                                        | Unique `(user_id, work_id)` and unique `(user_id, bucket, position)` deferrable. One entry per **work**, not per read or edition. |
| `ranking_state`       | user_id PK, version bigint                                                                                            | Bumped on every ranking change. Used for optimistic concurrency.                                                                  |
| `ranking_comparisons` | id, user_id, subject_work_id, opponent_work_id, outcome enum (subject_better, opponent_better, too_close), created_at | The raw comparison log for auditing, "why is this here?" and future re-calibration.                                               |

A `ranked_books` view derives the displayed score (never stored, since it shifts as the list grows).

### 3.5 Social and lists

| Table                 | Key columns                                                                                   | Notes                                                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `feed_events`         | id, actor_id, type enum, work_id, read_id null, payload jsonb, created_at                     | `payload` snapshots things that change later (e.g. the score at the time of ranking). Cascades when the source row is deleted. |
| `lists` _(v1.5)_      | id, user_id, title, description, is_ranked bool, visibility enum (public, followers, private) |                                                                                                                                |
| `list_items` _(v1.5)_ | list_id, work_id, position, note                                                              |                                                                                                                                |
| `likes` _(v1.5)_      | user_id, read_id null, list_id null                                                           | CHECK exactly one target, so FKs stay real instead of polymorphic ids.                                                         |
| `comments` _(v1.5)_   | id, user_id, read_id null, list_id null, body, has_spoilers, deleted_at                       | Same exactly-one-target pattern. Soft delete keeps threads intact.                                                             |

## 4. Ranking: the approach (please review closely)

### 4.1 The flow

1. Finishing a read prompts **"How was it?" → Loved it / It was fine / Didn't like it**. If the user gave a star rating, we preselect the bucket (≥ 4 → loved, 2.5–3.5 → fine, ≤ 2 → disliked), and they can change it.
2. **Binary insertion** within that bucket. The bucket's books are ordered best → worst. We show the new book against the middle book: "Which did you like more?" Each answer halves the range.
   - Comparisons needed: at most ⌈log₂(k+1)⌉ for a bucket of k books. 10 books → 4 taps, 100 → 7, 1,000 → 10. That's fast enough to stay fun.
   - **"Too close to call"** stops the search and places the book directly above the current pivot.
   - **Undo** steps back one comparison. **Skip** defers ranking. The book sits in an "Unranked" tray and the user can rank it later.
3. A result screen shows "#12 overall · 8.4", the neighbors above and below, and a share card.

Search runs **on the client** against the already-loaded bucket, so each tap is instant. The final answer is submitted once, along with the comparison log and the `ranking_state.version` the client started from. The `rank-insert` function then:

- validates (book is on the user's `read` shelf, position in range, version matches),
- takes `pg_advisory_xact_lock` on the user, shifts positions ≥ p down by one, inserts the row, bumps the version, and writes comparisons + a feed event,
- on a version mismatch (another device changed the list), returns `409`. The client reloads the bucket and replays the recorded answers where it can, or restarts the search.

**Known weakness**: binary insertion trusts every answer, so one inconsistent early tap misplaces a book by a lot. Mitigations:

- (a) "Re-rank this book" anywhere.
- (b) A later optional "Tune my list" mode that runs a few comparisons between neighbors and fixes local errors.
- (c) The comparison log lets us detect contradictions later.

### 4.2 Rank → displayed 0–10 score

Each bucket owns a score band:

| Bucket      | Band       |
| ----------- | ---------- |
| Loved       | 7.0 – 10.0 |
| Fine        | 4.0 – 6.9  |
| Didn't like | 0.0 – 3.9  |

For the book at index _i_ (0 = best) in a bucket of _m_ books:

```
score = lo + (hi − lo) × (m − i) / m        rounded to 1 decimal
```

So a bucket's best book always sits at the top of its band (your favorite book is a 10.0), and the worst sits just above the band floor. For example, with 4 loved books the scores are 10.0, 9.3, 8.5 and 7.8.

Properties:

- Scores are **relative and move** as you rank more books. That's intended (Beli works the same way), and the UI says so in one line.
- Your overall ranked list is loved → fine → disliked, each in bucket order, so overall rank and score always agree.
- **Scores stay hidden until you've ranked 5 books** (decided), because with 2 books a score means nothing. Before then you see positions only.
- **Star ratings stay as a separate, per-read diary field** (decided: keep both): "how did this read feel", Letterboxd-style. The score is "where does this book sit among everything I've read".

All of this is pure TypeScript in `src/ranking/` (`nextPivot`, `applyAnswer`, `insertionIndex`, `scoreFor`). It gets exhaustive tests: every possible answer path for small k, a property-style check that answers from a hidden "true" order always reconstruct that order, and the comparison-count bound. The SQL view reproduces `scoreFor`, and a pgTAP test checks that both agree.

## 5. Screens

**Auth and onboarding**: Welcome (cover-wall hero) · Sign in · Sign up · Forgot password · Choose username (avatar upload in M6) · Optional import: since M7, onboarding mentions that a Goodreads or StoryGraph library can be imported from the Log tab (also in Settings), without adding a step.

**Tabs**

1. **Home**: friends' feed (cover-forward cards: "Ana ranked _Piranesi_ #3 · 9.6"), plus an empty state that suggests people to follow and inviting friends.
2. **Search**: books (title/author/ISBN), people. Scan a barcode (phones, since M7).
3. **Log (+)**: a quick sheet to log or shelve a book.
4. **Ranked**: your ranked books as a wall (a bigger cover is a higher rank) or a numbered list, bucket filters, and an "Unranked" tray.
5. **Profile**: header + stats, then tabs: Shelves (grid per status) · Diary · Reviews · Lists (v1.5).

**Detail and flows**: Book detail (big cover, meta, your status, your reads, friends' scores, reviews with spoilers collapsed) · Edition picker · Author page · Series page · Log-a-read sheet · **Ranking flow** (bucket → comparisons → result) · Review detail (+ comments v1.5) · Other user's profile (private-account state, follow/requested) · Followers / Following · Follow requests · Settings: account, privacy (private account), blocked & muted, delete account · Report sheet (reachable from every profile, review and comment).

## 6. Design direction

**Replaced on 2026-12-31** by the owner's choice of "After hours" (dark), "Daylight" (light) and the ranked wall. The look, tokens and the step-by-step plan are in [REDESIGN.md](REDESIGN.md).

Still true from the first design: covers do the visual work and the chrome stays quiet; dense cover grids; the comparison shows two big covers and settles with a small motion that respects reduced-motion; no template look and no stock illustrations; a book without a cover gets a typographic one, never a grey box; every pairing the UI uses meets WCAG AA, checked by `src/theme/contrast.test.ts`.

## 7. Milestones

Each milestone is a working vertical slice with tests. It's built as small commits and ends with a short "what changed" summary.

**M1: Scaffold, auth, profile, CI, schema + RLS**

- Expo app (Router, TS strict, web), theme tokens + fonts, ESLint/Prettier, Jest.
- Local Supabase, the **full schema migration for §3.1–3.4 + `feed_events`**, all RLS policies, `can_view_user`, and pgTAP tests for each table's policies (owner / follower / stranger / blocked / private).
- Auth: email/password, Apple, Google. Onboarding (username), profile view/edit, account deletion.
- Write-path skeleton (§2.4) with one real function (`update-profile`).
- GitHub Actions: lint, typecheck, Jest, `supabase db reset` + `supabase test db`, Deno tests. Claude Code hooks (lint changed file on edit, typecheck on stop) and the Supabase MCP config pointed at the dev project.
- _Done when_: you can sign up on web and a simulator, set a username, edit your profile, delete your account, and CI is green.

**M2: Book search and detail**

- `book-search` and `book-resolve`, ISBN normalization, external-id dedupe, Open Library + Google gap-fill, cover rendering with typographic fallback.
- Book detail, edition picker, author page.
- _Tests_: ISBN utils, provider normalizers (against recorded fixtures, never live APIs in CI), dedupe (the same book arriving via OL, Google and ISBN yields one work).

**M3: Shelves and logging reads**

- Set shelf status, log-a-read sheet (dates, half-star rating, review, spoiler flag, re-read), diary, shelves grid, and spoiler-collapsed review display.
- _Tests_: write functions + Zod, RLS on reads for private accounts, shelf/read consistency.

**M4: Pairwise ranking**

- `src/ranking/` logic, the ranking flow UI, `rank-insert` with versioning, the ranked list (grid + list), unranked tray, re-rank, score view.
- _Tests_: exhaustive and property tests per §4, concurrency (409 path), SQL/TS score agreement.

**M5: Follows, feed, public profiles**

- Follow/unfollow, requests for private accounts, block/mute/report UI, feed triggers + home feed, public profile with stats (books this year, pages, average rating, top authors, score distribution), and web share pages with OG tags.
- _Tests_: feed visibility matrix (follow states × privacy × blocks × mutes).

**M6: Polish**

- Empty/loading/error states everywhere, accessibility pass (labels, dynamic type, contrast, screen reader on the ranking flow), dark mode, app icon + splash, haptics.

**M7: Import and ISBN scan**

- Goodreads/StoryGraph CSV import (high priority for retention: map shelves, ratings, dates and reviews, then offer "rank your imported reads" one after another) · ISBN barcode scan (`expo-camera`).

**Later (v1.5)**: Lists · likes · comments (their tables are added then).

## 8. Dependencies to approve

Added in M1: `expo-apple-authentication`, `expo-crypto`, `expo-secure-store`, `expo-localization`, `i18next` + `react-i18next` (approved for i18n), `@expo-google-fonts/fraunces`, `@expo-google-fonts/instrument-sans`, `@tanstack/react-query`, `zod`, `@supabase/supabase-js`, plus dev tools (`jest-expo`, `@testing-library/react-native`, `prettier`, `supabase` CLI). Google Sign-In and AsyncStorage were **not** needed. Still expected for M2–M5: `expo-image`, `react-native-reanimated` (ranking motion, already in the Expo template), `expo-haptics`. I'll ask again before adding anything outside this list.

Added in M6: `expo-haptics` (planned), and `expo-image-picker` + `expo-image-manipulator` for profile photos (approved 2026-12-20). The ranking motion uses React Native's own `Animated`, so Reanimated stays unused.

Added after M6: `@expo-google-fonts/google-sans` (approved 2026-12-20), only for the "Continue with Google" label, which Google's guidelines set in Google Sans Medium. It's a 2 MB font, so the Google button loads it itself instead of the app loading it at startup.

Redesign step 1: `@expo-google-fonts/familjen-grotesk` and `@expo-google-fonts/figtree` (approved 2026-12-31) replaced `@expo-google-fonts/fraunces` and `@expo-google-fonts/instrument-sans`.

Added in M7: `expo-camera` (barcode scanning) and `expo-document-picker` (choosing an export file), approved 2026-12-20. `expo-file-system` was added with them and then dropped: `fetch` reads the picked file on every platform, and Expo Go's file-system API refuses the picker's cache folder on Android. The web scanner would need `barcode-detector`'s WebAssembly fetched from a CDN in browsers without a native `BarcodeDetector`, so web has no scan button.

**Costs you'll hit** (I won't sign up for any of them): Apple Developer Program ($99/yr) for iOS builds, the Google Play one-time fee ($25), and possibly EAS Build/Update beyond the free tier. Supabase's free tier pauses inactive projects, which is fine for dev, but production will likely need the Pro plan.

## 9. Decisions

- **Stars vs score**: keep both. Stars are per read, and the 0–10 score is per book from ranking.
- **Score threshold**: 5 ranked books.
- **Platforms (2026-12-19)**: iOS release is paused. Android and web come first. The code stays cross-platform, and Apple sign-in remains required whenever iOS ships with Google sign-in.
- **Monetization**: free app / side project with no paid tier, so Google Books' no-charging clause isn't an obstacle. Open Library stays canonical, and Google Books is non-persisted gap-fill.
- **Hardcover**: not used.
- **Ranking visibility**: follows account privacy. No separate score toggle for now.
- **Covers**: hotlink Open Library covers with on-device caching. No copies in Storage yet.
- **Write path**: all writes go through Edge Functions with Zod (§2.4).
- **Moderation**: the owner triages reports in the Supabase dashboard. M5 adds an `open_reports` view.
- **Minimum age**: 13+, confirmed at sign-up.
- **Web**: public book and profile pages get shareable URLs with Open Graph previews, which needs Expo Router's server output (since M5), so the web app runs on a host that executes server code.
  - **Host (2026-12-20): Cloudflare Workers, free plan**, via expo-server's `workerd` adapter (`cloudflare/`, `wrangler.jsonc`). Free: 100,000 Worker requests a day; static assets (JS, fonts, images) free and uncounted; 10 ms CPU per request; a `*.workers.dev` address, custom domains allowed, and no commercial-use restriction. Measured: a warm server render takes 1.5–5 ms of CPU. Loading the 2.7 MB server bundle takes ~25 ms, so the Worker loads it at startup (1 s allowed) rather than in the first request. Over the daily limit, requests fail until midnight UTC; nothing is billed.
  - Rejected: **Expo Hosting free** (the same Cloudflare runtime and 10 ms limit, but only 100,000 requests a month, cached requests still count, and no custom domain on Free, which would mean changing every shared link's domain later). **Vercel Hobby** (1M invocations a month, but non-commercial use only). **Netlify free** (300 credits a month, a production deploy costs 15, and the site pauses when credits run out).
  - Domain: the owner registers it. Until then links use the `workers.dev` address. Moving to a custom domain later means old links keep working only if the `workers.dev` route stays up. SEO indexing is deferred.
- **Usernames**: 3–20 chars, `[a-z0-9_]`, with a reserved-words list. Changeable once every 30 days.
- **Ranking unit**: the work, not the edition.
- **Cover choice (2026-12-20)**: one cover per book (stored apart from the copy you own), shown everywhere your library appears. Each read still records its own edition. No uploaded covers.
- **Supabase**: the dev project ref is `wqlhdidksfasiegcolhv`. Local development uses the Supabase CLI in Docker. There's no production project yet.

## 10. Open questions for you

1. **Languages.** Under discussion: ship English-only at launch on an i18n-ready codebase, or launch with more languages (which ones)?

## 11. Milestone log

### M1: Scaffold, auth, profile, CI, schema + RLS (done)

- **App**: Expo SDK 58, Expo Router (`src/app`), TypeScript strict, web/iOS/Android. Theme tokens with the Fraunces + Instrument Sans pairing, light and dark. i18next with typed keys, English only, ready for more languages and RTL.
- **Auth**: email/password sign-up, sign-in and reset via Supabase Auth, with an Apple/Google code path (needs provider credentials, see below). Route guards cover signed-out, onboarding and app. Native sessions live in the OS keychain/keystore.
- **Profile**: onboarding (username + 13+ confirmation), profile view, edit, private-account switch, sign out and in-app account deletion.
- **Database**: the full §3.1–3.4 schema plus `feed_events`, RLS on every table, the `app_writer` write path, and reserved usernames with a 30-day change rule. 59 pgTAP tests.
- **Edge Functions**: `update-profile` and `delete-account`, with Zod validation and 5 integration tests against the local stack.
- **Tooling**: GitHub Actions CI (app checks + web bundle; DB/RLS + functions against a local stack), Claude Code hooks (lint on edit, typecheck on stop), and Supabase MCP config (local + hosted dev, read-only).
- **Post-review fixes**: single-use auth-code exchange (Android delivers the OAuth redirect twice); the navigator stays mounted while the profile loads; email links use `token_hash` + `verifyOtp`, so they work on any device (templates in `supabase/templates/`); feed events respect the privacy of a second user they name; Google nonce check back on.
- **Deployed to the hosted dev project** (2026-12-19): all 8 migrations and both Edge Functions. The first push showed that hosted projects don't auto-grant new tables to `anon`/`authenticated`, so a follow-up migration adds explicit grants and local config now matches (`auto_expose_new_tables: false`).
- **Email templates on hosted**: Supabase's free tier won't accept custom templates with its built-in mailer. Until a custom SMTP provider is set up, hosted confirmation and reset emails use the default links, which still work but only on the device and browser that asked for them. Once SMTP is configured, push `supabase/templates/*.html` (`npx supabase config push`).
- **Not yet done / needs the owner**: Apple provider credentials (iOS paused); custom SMTP for hosted emails; avatar upload (moved to M6).

### M2: Book search and detail (done)

- **Catalog in the database**: `private.upsert_book(payload)` adds or refreshes a book and returns its work. It finds an existing work by Open Library work key, then by edition ISBN-13 or edition id (OL edition, Google volume), then (Google only) by normalized title + primary author, flagged `fuzzy`. Open Library overwrites; Google only fills gaps and never stores descriptions or images. A global advisory lock serializes catalog writes. `private.search_catalog(q)` is an index-backed trigram search on titles and author names, plus exact ISBN.
- **Edge Functions**: `book-search` answers from the catalog first; with fewer than 8 matches it adds Open Library hits, then Google ones if a key is set. It dedupes by OL key, ISBN and title + author, and degrades to catalog results (`partial: true`) when a provider is down. `book-resolve` turns an OL key, Google volume or ISBN into our work id. It reuses fresh copies (under 30 days old) and fetches and upserts otherwise, keeping a stale copy if a provider fails. Both need a signed-in user. Open Library requests identify the app with the repo URL (owner-approved), for the 3 req/s limit.
- **App**: search tab (debounced, ISBN-aware, shows when results are partial), book detail (big cover, authors, first-published year, collapsible description), inline edition picker (format, year, publisher, pages, language, ISBN), author page (photo, bio, books in our catalog). Covers come from Open Library via expo-image disk cache, with a typographic fallback whose cloth color is derived from the title.
- **Tests**: ISBN utils and normalizers against recorded Open Library responses (Google fixtures are hand-written from the documented format, since the keyless quota was exhausted); a Deno test that sends real OL + Google + ISBN data through the upsert and gets one work; 16 pgTAP tests for upsert/search; HTTP tests for both functions using seeded catalog rows. CI points `OPENLIBRARY_BASE_URL` at a closed port, so no test can reach a live API.
- **Checked by hand**: web and an Android 16 emulator (Expo Go) against the local stack: sign-in and a kept session, search, ISBN search, resolving a new book, book detail, edition picker, author page and hardware back.
- **Fixed along the way**: screens under a navigation header padded for the status bar twice (also in M1's settings and profile edit); dropped the deprecated Supabase `lock` option and Expo Router `initialRouteName`.
- **Needs the owner**: a Google Books API key (an Edge Function secret, `GOOGLE_BOOKS_API_KEY`) to switch on Google gap-fill; until then search uses our catalog and Open Library only. Expo Go's next store release will support only SDK 59, so Android testing on a phone will soon need a development build (`expo-dev-client`, a new native dependency) or an SDK upgrade.

### M3: Shelves and logging reads (done)

- **Writes**: `set-shelf`, `log-read` and `delete-read` Edge Functions over `api.set_shelf`, `api.log_read` and `api.delete_read`, validated by shared Zod schemas (`_shared/schemas/library.ts`) and again in the database. Ratings are 0.5–5 in half stars; dates are calendar days (no time zone); an in-progress read has no finish date or rating; a finish can't come before the start or after tomorrow.
- **Shelf and read consistency**: logging a new read sets the shelf (in progress → Reading, finished → Read, DNF → Did not finish); editing a read moves the shelf only if its status changed; deleting a read or setting a shelf by hand never touches reads. A unique index allows one in-progress read per book (`read_in_progress` error otherwise). New error codes: `read_not_found`, `read_in_progress`.
- **App**: shelf chips and "Log a read" / "Finish reading" on the book page, with "Your reads" and other readers' reviews. A log sheet (status, start and finish dates on a dependency-free calendar that follows the locale's week start and RTL, half-star rating by tap or drag and adjustable for screen readers, review, spoiler flag, re-read defaulting on when you've finished it before, edition, two-tap delete). The Log tab shows what you're reading with a Finish button. Profile gets Shelves (cover grid with counts) and Diary. Spoiler reviews stay collapsed until tapped, per review.
- **Tests**: 24 pgTAP tests for the write functions (consistency rules, validation, one in-progress read, other users' reads out of reach, no direct client access); 3 HTTP tests for the functions; Jest for date and rating helpers, the shared schemas and spoiler hiding. Reads' visibility for private and blocked accounts was already covered in M1.
- **Checked by hand**: web and the Android emulator against the local stack: shelving, starting and finishing a read, rating by tap and drag, spoiler reveal, diary, shelves grid, edit, delete, re-read.
- **Fixed along the way**: on web, Pressable's `onPress` has no touch position (it comes from the DOM click), so the star input uses responder events; react-native-web switches ignored the theme's thumb colour (new shared `Toggle`); the log sheet falls back to the book page when opened by URL with no history.

### M4: Pairwise ranking (done)

- **Logic** (`src/ranking/`): binary insertion as a pure function of bucket size and answers (`resolve`), so undo is dropping the last answer; `replayAnswers` reuses earlier answers after a conflict; `scoreTenths` computes §4.2 in integer tenths with round half up, so TypeScript and SQL agree exactly; `bucketForRating`; `rankedList`.
- **Database**: `private.score_tenths`; a `ranked_books` view (security invoker, so rankings RLS applies) with overall rank, bucket size and score, which is null until 5 books are ranked; `api.rank_insert` and `api.rank_remove`. Each takes a row lock on `ranking_state`, rejects a stale version (`ranking_conflict`), keeps positions dense and bumps the version.
  - `rank_insert` **re-runs the insertion search over the stored bucket**: every comparison must be against the right pivot and the answers must lead to exactly the submitted position. Nobody can place a book where their answers don't put it.
  - New error codes: `ranking_conflict`, `book_not_read`, `ranking_not_found`.
- **Edge Functions**: `rank-insert` and `rank-remove`.
- **App**:
  - The ranking flow ("How was it?" with a bucket suggested from the rating → "Which did you like more?" with Too close to call, Undo and Skip → result with rank, score and neighbours). On a 409 it reloads, replays the answers that still apply and asks only what it doesn't know.
  - Finishing an unranked book in the log sheet goes straight into the flow.
  - The Ranked tab: a "To rank" tray of read books, and the ranked list as a list grouped by bucket or a grid with rank badges.
  - The book page shows rank and score, with Re-rank and Remove.
  - The profile shows the ranked count.
- **Tests**:
  - Every answer path for buckets of 0–9; truthful answers rebuild a hidden order (exhaustive up to 40, random up to 120 books); the ⌈log₂(k+1)⌉ bound up to 4,096.
  - Score properties, plus 279 generated SQL/TS agreement cases (a Jest test keeps `085_ranking_scores.sql` in sync with `scoreTenths`).
  - 31 pgTAP tests for the write path and view.
  - HTTP tests, including two concurrent inserts where exactly one wins and the other gets a 409.
  - Component tests for the flow's submit payload, undo and both 409 recovery paths.
- **Checked by hand**: web and the Android emulator against the local stack: first book, comparisons, too close, undo, skip, scores appearing at the fifth book, re-rank into another bucket, removal, the hand-off from the log sheet, and a real conflict (a book removed through the API mid-flow; the stored comparison log shows only the replayed answer).
- **Fixed after code review**:
  - A ranked book being re-read can be re-ranked: anything on the read shelf, with a finished read or already ranked can be ranked.
  - A failed background refetch no longer unmounts the flow.
  - A double tap can't submit twice.
  - A failed reload after a conflict shows an error with Try again / Undo instead of a spinner or a retry loop.
- **Fixed in the second hand-test pass**:
  - The result screen spun forever when the list couldn't load after a successful save. It now says the book is placed and offers Try again / Done.
  - A failed background profile refetch (with the profile cached) replaced the whole app with an error screen. This dated from M1.
- **Deferred**:
  - The `ranked` feed event (with the score snapshot) comes with the M5 feed triggers.
  - The result screen's share card comes with M5's share pages.
  - "Tune my list" (§4.1 b) is still to come.

### M5: Social (done)

- **Database** (`20261220120000_social.sql`):
  - Feed triggers write `started_reading`, `want_to_read`, `finished_read`, `reviewed`, `ranked` (with a rank and score snapshot) and `followed` events, without duplicates: re-shelving within 24 hours replaces the event, a review added straight after finishing doesn't add a second one, and re-ranking replaces the `ranked` event.
  - `home_feed`: a security-invoker view of my events plus those of accepted follows, minus mutes. RLS removes private and blocked content.
  - `profile_stats(user, year)`: books and pages this year, average rating, top authors, bucket counts and an 11-bin score distribution. It runs as the caller, so it reports zeros for anything RLS hides.
  - `api.follow`, `unfollow`, `respond_to_follow_request`, `remove_follower`, `set_block`, `set_mute`, `file_report` and `blocked_accounts`. A repeat report while one is open returns the open one.
  - `private.open_reports` is the triage view for the owner (service role only).
- **Edge Functions**: `follow` (follow, unfollow, accept, decline, remove), `block` (block, unblock, list), `mute`, `report`.
- **App**:
  - Home is a cover-forward feed with infinite scroll, ranked chips ("#3 · 9.6"), stars, spoiler-veiled reviews and Report on others' reviews.
  - `/u/<username>` works signed out: follow button (two taps to undo), counts, reading stats with a score histogram, ranked list and library, a private-account state, and Mute, Block and Report. Follower and following lists, with Remove on your own followers.
  - Follow requests, muted and blocked lists (from Settings), and a report form with no reason pre-selected.
  - People search on the Search tab. The Profile tab shows stats and pending requests.
  - Share on the ranking result links to `/u/<username>/book/<workId>`: one person's take on one book. It uses the system share sheet, or copies the link on browsers without one. `EXPO_PUBLIC_WEB_URL` (optional, public) sets the link's host for native.
- **Web share pages**: server output, `src/app/+html.tsx`, and `generateMetadata` on the two public routes. The server reads as an anonymous visitor (anon key, plain REST), so previews show exactly what a signed-out reader could see: a private account's book page previews the book only, and spoiler reviews are never quoted.
- **Tests**:
  - pgTAP: a 36-case visibility matrix for the feed (privacy × follow state × block direction × mute), feed trigger rules and payloads, profile stats, and every social write path, including blocked and unfinished profiles.
  - Deno HTTP tests for the four functions.
  - Jest: the feed card, follow button states, histogram labels, people-search escaping, share links, Open Graph metadata, and relative times with and without `Intl.RelativeTimeFormat`.
- **Checked by hand**:
  - Web, both the dev server and the production server build (`expo export` + `expo serve`): signed-out profile, private profile and share page; feed; report; follow, unfollow and follow back; requests; mute; block and unblock; people search; share (share sheet and clipboard); stats and histogram. curl confirmed the Open Graph tags.
  - Android emulator: feed, people search, profile, stats and histogram.
- **Fixed during hand tests**:
  - The feed crashed on Android: Hermes has no `Intl.RelativeTimeFormat`, so relative times now fall back to locale strings.
  - Avatars for accounts without a display name showed "@".
  - A profile with no logged reads showed "0 books / 0 pages" tiles.
- **Deviations**:
  - The blocked list goes through the `block` Edge Function (`action: 'list'`). The blocker can't read the blocked person's profile through RLS (blocks hide both ways), and a public security-definer function would break the access-model rule.
  - A block makes the profile "not found" in both directions, so following a blocked person fails with `profile_not_found`.
- **Notes**:
  - Feed `ranked` events keep the rank and score from when the book was placed. They don't move when later books shift the list.
  - Signed-out visitors who tap a book on a public profile land on the welcome screen, because book pages are signed-in only.
  - `expo serve` reads `.env.local` at runtime, which points at the hosted dev project. To test server rendering against the local stack, set `EXPO_PUBLIC_SUPABASE_URL` and the key on the command line.
- **After code review** (before merge): undone activity now retracts its feed events (a cleared shelf, a read edited away from finished, a cleared review), and refinishing a read never makes a second event. You can report someone you blocked. Failed loads show an error with Try again instead of an endless spinner or a false empty state. Sharing never claims a copy it didn't make. Link previews accept any username case and fall back to the default preview when Supabase is unreachable. The feed and stats refresh after logging, shelving and ranking.
- **Deployed** 2026-12-20: migration and functions on the hosted dev project; the web app at `https://spineboard-web.spineboard.workers.dev` (the account's `workers.dev` subdomain was created by Wrangler's first deploy).

### M6: Polish (done)

- **Contrast**: every color pairing the UI uses meets WCAG AA, and `src/theme/contrast.test.ts` checks them all, typographic covers included. Dark oxblood, light gilt and light faded brick moved slightly. A new `outline` token (3:1) marks control boundaries: text and date fields, switches, segmented controls, chips, bucket choices and empty rating stars. `rule` is now only for dividers.
- **Dark mode**: the navigator has a palette-based theme and the native root view follows the scheme, so transitions, modals and the area behind the keyboard never flash white.
- **Ranking flow**:
  - A pick lifts the chosen cover and fades the other, then the next pair fades in. This uses React Native's `Animated`, takes 180 ms, and is skipped entirely when reduce motion is on.
  - Screen readers hear each new pair ("Piranesi or Circe? At most 2 more questions") and the placement. This uses announcements on native and, on web, one polite live region that stays on the page while its text changes (screen readers ignore a region that arrives with its text already in it).
- **Haptics** (phones only, never for errors): a selection tick for picks, buckets and star steps; a light tap for follow and shelving; success when a read is saved or a book is placed.
- **States**:
  - Every screen and section with server data tells loading, empty, missing and failed apart. A failure with nothing cached shows the error and Try again; it never shows an empty state or "not found".
  - Missing or malformed book and author ids are "not found" rather than a retryable error, on every screen that takes one: queries keyed by a malformed id return nothing instead of asking Postgres.
  - Offline database reads say "Can't reach Spineboard".
  - A failed background refetch never throws away the log form.
- **Accessibility**: every touchable has a role and a label (or its text). At large text sizes, the calendar's day numbers, tab labels and tab icons stay inside their shapes, and avatar initials are sized to their circles. (iOS draws tab icons at a fixed size, so they aren't scaled there.) Covers and stars already ignore font scaling and carry text labels.
- **Profile photos** (moved from M1):
  - Add, change or remove from Edit profile.
  - The system photo picker needs no photo-library permission. The photo is cropped to a centered square and resized to a 512 px JPEG on the device, about 20 KB.
  - JPEG has no transparency, so a PNG, WebP or GIF that may be transparent is drawn on `PHOTO_BACKDROP` (the light paper color) on web, and saved as WebP on phones, where avatars show it on the same color. A logo looks the same everywhere and never turns black.
  - It's stored through the `avatar` function (§2.4). Replaced photos are deleted, and so are an account's photos when it's deleted. Setting a photo spares another device's upload that is still on its way to being set.
  - Photos show on profiles, people lists, the feed and share pages.
- **App icon, splash, favicon**: three book spines on a shelf and one leaning back against them, in the palette's colors. The Android adaptive icon has a monochrome layer, and there's a dark splash. `assets/brand/*.svg` is the source; `node scripts/render-icons.mjs` renders the PNGs with headless Chrome.
- **Tests**:
  - pgTAP for the avatars bucket: no direct writes or deletes, and the own-folder rule.
  - Deno tests for `avatar`: auth, input, upload/replace/remove, WebP, someone else's file, traversal, a file that isn't what its name says, the cap on pending uploads, two devices uploading at once, and cleanup on account deletion.
  - Jest: contrast for every pairing, the pick motion with reduce motion on and off, the persistent web live region, the photo controls and format choice, uuid checks, network error detection and base64.
- **Checked by hand**:
  - Web in dark mode: photo upload (a landscape JPEG and a 1400 px PNG both became 512 px JPEGs, and the replaced file was deleted), avatars in the header, feed and lists, the ranking motion (measured: 1.04× lift, other cover faded, next pair at about 360 ms), and the live-region text.
  - Android in dark mode at 2× text: feed, Ranked, the comparison and result screens, the log sheet and calendar, and photo add (system picker and crop) and remove.
  - After code review: a transparent PNG became a WebP with transparency on Android and a JPEG on the backdrop color on web (not black), and the replaced file was deleted; `/u/<name>/book/foo` and `/log-read?workId=foo` say "Book not found"; on web one live region read "Timequake is placed", "Dune or Timequake? At most 1 more question" and "Dune is placed" across three screens.
- **Notes**:
  - Expo Go shows its own icon and splash, so the new ones appear only in a native build.
  - Haptics can't be felt on the emulator. They're covered by the ranking test (the pick fires once) and by reading the code.

### M7: Import and ISBN scan (done)

- **Import** (Log tab, Settings, and a hint on onboarding):
  - Choose a Goodreads or StoryGraph export (CSV). The app reads it (quoted fields, line breaks in reviews, Excel's byte-order mark), says which service it's from and what's in it, and imports it in steps with a progress bar. It can be stopped, and continued later if the app was closed.
  - Mapping: shelves (Goodreads' read, currently-reading, to-read and DNF-like custom shelves; StoryGraph's four statuses), every dated read (StoryGraph's ranges, rereads marked; Goodreads keeps only the latest), ratings to the nearest half star, reviews as plain text with paragraphs, Goodreads' spoiler flag. Day-first or month-first dates in older StoryGraph exports are worked out per file. Reviews over 20,000 characters are left out (and counted in the preview); dates in the future are dropped.
  - Finding books: by ISBN first (catalog, then Open Library, then Google), then by title and author (catalog, then Open Library search), keeping only a strict match: the same author surname and the same title, where an exact title (subtitle included) beats a match on the main title alone, and a subtitle that marks an adaptation or a guide ("Dune: The Graphic Novel") never matches. A wrong book on someone's shelf is worse than one they search for by hand, so anything else is "couldn't find", listed after the import with a Search button that fills in the title and author.
  - Nothing you logged changes, re-importing adds nothing twice, imported activity makes no feed events, and the rows' details are cleared once applied (§2.4, §3.3).
  - If a book source fails on a row, the row goes to the back of the queue and the import pauses for 15 seconds instead of marking it not found. After three failures the row is "couldn't be imported", so one bad row can't hold up the rest. Two starts at once (a double tap) take turns on the server, and the app sends once.
- **Rank your imported reads**: after an import, and on every rank result while unranked reads remain, "Rank the next one (N left)" goes straight to the next book.
- **ISBN scan** (Android and iOS): Search → Scan a barcode. The camera explains itself before the system prompt, offers Settings if access was refused, reads EAN-13 barcodes starting 978/979, looks the ISBN up once and opens the book. The camera runs only while the scanner is the screen on top and the app is in the foreground.
- **Tests**:
  - pgTAP: starting (and cancelling a running import), adding rows (retries, positions, the ISBN check), applying (shelf kept, want to read moved on, duplicate reads skipped, future reads dropped, no feed events, details cleared), deferring, finishing, failing, cancelling, and that nobody else can see or touch an import.
  - Deno: title/author matching (adaptations and guides rejected, exact titles first), and the `import` function over HTTP: auth, input, a whole import (by ISBN, by title and author, not found) with no feed events, cancelling, two simultaneous starts, and someone else's import.
  - Jest: the CSV reader and both mappings (every row checked against the server's schema, emoji never cut in half), the import screen (preview, send, a double tap sending once, process to the end, the not-found search, continue and stop), "Rank the next one", and the scanner (non-ISBN barcodes, one lookup per book, not found, no navigation once covered, camera off when covered).
- **Checked by hand**:
  - Web: a Goodreads export (5 books) imported in about 10 seconds; the database had the shelves, dates, half-star ratings and the review's paragraphs and `&amp;`, and no feed events. Importing it again found all 4 "already in your library" with no duplicate reads. "Rank your imported reads" → rank → "Rank the next one (5 left)" → the next book. The not-found book's Search opened Search with its title and author.
  - Android: a StoryGraph export from Downloads (BOM, "García Márquez", curly quotes) imported with two Circe reads (the later one a reread with the 3.75 → 4 rating), a DNF with dates and an in-progress read. The scanner's permission explanation and system prompt, and the camera stopping under another screen and in the background (checked with `dumpsys media.camera`).
- **Notes**:
  - The emulator's camera shows a test pattern, so decoding a real barcode needs a phone. The decision logic is covered by the scanner tests, and the lookup is the same `book-resolve` call Search uses for typed ISBNs.
  - Imports run while the import screen is open, about a second or two per book that isn't in our catalog yet, so a 1,000-book library takes a while. That keeps us inside Open Library's rate limit; a background queue can come later if people need it.

### After M7: Your copy's cover

- On a book's page, pick an edition and "Use this cover": your shelves, diary, Ranked list, ranking screens, feed cards, your page for the book and its link preview all show that cover, to everyone who can see your library. "Use the default cover" undoes it. The log sheet shows it when a read has no edition of its own.
- Logging a read with an edition fills an empty choice but never replaces one (going back to the default counts as a choice). Changing a cover doesn't move a book up its shelf, make news, change your stats or change which edition you read.
- **Tests**: pgTAP for choosing, clearing, coverless editions, what never replaces a choice, the shelf timestamp, no feed events, every listing as a follower and signed out, a private account's choice, and that only `app_writer` can write. Deno for `set-cover` over HTTP and the computed field through the REST API. Jest for the book page's controls, feed covers and the link preview.
- **Checked by hand** (web): Dune's 2022 Orion edition chosen on its page showed on the profile shelf, in Ranked's "To rank" row and in the server-rendered link preview; "Use the default cover" put the default back.

### After M7: Faster offline errors

- With no connection, a screen now says so after about 3 seconds instead of about 25. The Supabase client's retries were stacked on TanStack Query's; only TanStack Query retries now (three tries).
- When the browser itself reports being offline, reads and saves used to wait silently for the connection. They now fail with "Can't reach Spineboard", and a save never goes out later unasked. What's on screen reloads when the connection returns.
- A ranking conflict reloads the list right away, instead of first waiting for the app's own refresh to fail.
- **After code review**: "Rank the next one" appears only once the new list version has loaded, so it can't report a conflict that never happened. Search offers Try again when it fails, and keeps results on screen when a background refresh fails. The feed's "load more failed" shows only when loading more failed.
- **Known limit**: if the sign-in token has expired (about an hour away from the app) and there's no connection, Supabase Auth retries the refresh for up to about 25 seconds before anything else runs. It has no setting for this, and cutting it short could sign people out.
- **Tests**: Jest runs the app's real query and Supabase clients against a failing network (reads, writes, reported offline or not, reconnecting), and the ranking flow with a refresh that never finishes.

### Redesign, step 1: Foundations

- New colors, fonts, corners and shared components on every screen, in light and dark. No layout changed.
- Color tokens are named by role (`wall`, `accent`, `loved`), so a future palette change doesn't leave misleading names.
- Covers have square corners and a thin edge, because many real covers are nearly black or white and melted into the page.
- **Fixed along the way**: the switch's knob was invisible in dark mode, unselected shelf chips had a divider-colored border, and the tab bar was too short for its labels.
- **Tests**: the contrast test covers the new pairings (ranking colors as text, segmented control, tab bar, danger buttons, switch knob).
- **Checked by hand** (web, phone width, light and dark, local data): home, search, log, ranked, profile, edit profile, book, log a read, rank, settings, a share page, welcome and sign-in.

### Redesign, step 2: Ranking and the wall

- **The wall** is the Ranked tab's default view: ranked books hang in rows, a bigger cover is a higher rank, and the frame's color is the feeling (with a key, and the word in each label). The layout is a pure function (`src/ranking/wall.ts`).
- The list stays, with headings and scores in the feeling's color. The chosen view is remembered on the device (`src/lib/device-setting.ts`: `localStorage` on web, SecureStore on native, so no new package).
- Both views share one virtualized list, so a long wall doesn't load every cover at once.
- **The light** (`src/components/ui/spotlight.tsx`) is React Native's own radial gradient. It spills over its neighbours, so it's drawn behind them.
- The ranking flow is restyled: the lit book and frame-marked buttons, the lit pair, and a big rank between the framed neighbours. Its logic, motion and announcements are unchanged.
- **Tests**: the wall layout for 1 to 500 books at seven widths, wall labels, the remembered view (including blocked storage), and contrast for frames and for text over the light.
- **Checked by hand** with local data, ranking a book from start to finish: web in light and dark at phone width (and the wall at desktop width), and the Android emulator in dark mode. Not checked on iOS.

### Redesign, step 3: Home, book and profile

- **Home**: the newest book is large and lit; everything after it is a compact row.
- **Book page**: the cover is lit (brighter for a higher score), then your rank, score and feeling, your shelf and reads, reviews, the description, and editions last.
- **Covers at their own shape** on the featured feed book, the book page and shared pages. The cover fits a box of fixed size, so nothing moves when the image arrives. Grids and lists still crop to 2:3.
- **Profile**: your six best books as a small wall above the stats, for you and for visitors. Visitors also get the full wall or list, 50 books at a time. Score bars wear their feeling's color.
- **"Share your wall"** shares the public profile. It's hidden for private accounts and until something is ranked.
- **Fixed along the way**: tab screens counted the bottom safe area twice, which left an empty strip above the tab bar on Android.
- **Not built**: the mock-up's friends' average score and page count on the book page. The first needs a new database view, the second a choice of edition.
- **Checked by hand** with local data: web at phone width in light and dark (signed in, signed out, and a private account), and the Android emulator in dark mode. Not checked on iOS.

### Redesign, step 4: Search, logging, welcome, settings and launch art

- **Welcome** leads with three lit covers. They're ones we draw ourselves, for books out of copyright, because publishers' cover art isn't ours to put on a front page.
- **Search**: the best match is large and lit, and books you've ranked say where they stand. Scanning is an icon beside the field.
- **Log**: the book you're reading is large and lit, with the day you started it. **Log a read** has the lit cover, both dates on one row (a field takes the whole row while its calendar is open), and bigger stars with the number beside them.
- **Settings** are rows with an arrow, and follow requests show how many are waiting. Deleting an account is still one tap away in plain sight, and still asks twice.
- **Sign in with Apple** follows Apple's button rules: the native button on iOS, and Apple's own logo file elsewhere.
- **Icon, splash and favicon** wear the new colors (`scripts/render-icons.mjs`). Installed apps get them with their next build.
- **From step 3's code review**: signed-out visitors to a shared wall go to pages they can open (`src/features/books/open-book.tsx`), and "Show more" is gone once every book is hanging.
- **Checked by hand** with local data: web at phone width in light and dark, and the Android emulator in dark mode. Not checked on iOS, including Apple's native button.

### Redesign, step 5: Wide web layouts

- From 900px wide, the web app has a **header with real links** instead of the bottom tabs, at the same URLs. Narrower windows and the native apps are unchanged.
- **Home** hangs the four newest books in a lit gallery, with the rest two to a row. **The wall** uses the width and starts with bigger covers. **The book page** puts a large cover beside everything else. Other screens stay in the readable column.
- The server can't know the window's width, so it renders the narrow version, and the app switches as it starts (`src/hooks/use-wide.ts`). Nothing flashes, because the app shows nothing until it knows who's signed in.
- Resizing across the breakpoint keeps your page and anything half-written. Home's list starts again from the top.
- Header links return to the tabs already open. From a book or profile, that means the browser's Back button then goes to the page before it, as if you'd gone back yourself.
- **Not built**: the mock-up's "Waiting to be ranked" strip on Home (the Ranked tab has it), and its collage-style wall. The wall keeps its rows, which work for any number of books.
- **Checked by hand** on web with local data: 1440px and 920px in light and dark, a phone width, following the links, and resizing mid-review.
