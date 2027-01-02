# CLAUDE.md

This is the working guide for anyone (human or agent) changing this repo. Keep it current. Any change to the stack, conventions or commands is updated here in the same commit.

## Product

Spineboard is a social book tracker: "Letterboxd for books, with Beli-style ranking."
Users track a personal library, log reads (dates, half-star rating, review), rank the books they've read through pairwise comparisons, and follow friends. It runs on web, iOS and Android from one codebase.

**What sets us apart (keep it front and center):**

1. The pairwise ranking experience. It should be fast, satisfying and honest.
2. A beautiful, cover-forward social feed. Cover art is the hero.

Competitors include Goodreads, StoryGraph, Hardcover, Fable, Margins, Dogear and Pagebound. Differentiate from them instead of copying.

The full plan (data model, screens, milestones, open questions) is in `docs/PLAN.md`. The look and the redesign's steps are in `docs/REDESIGN.md`.

## Stack

- Expo (React Native) + Expo Router + TypeScript (strict), with web support via react-native-web
- Supabase: Postgres, Auth, Storage, Row Level Security, Edge Functions (Deno)
- Zod for validation, with schemas shared between the app and Edge Functions
- TanStack Query for data fetching and caching
- Jest (jest-expo) + React Native Testing Library for the app. pgTAP (`supabase test db`) for schema and RLS. `deno test` for Edge Functions.
- Book metadata comes from Open Library (primary) and Google Books (gap-fill), cached in our own DB. See PLAN.md for the licensing caveats.

## Layout

```
src/app/                     Expo Router routes (screens only, thin)
  (auth)/                    signed-out screens: welcome, sign-in, sign-up, forgot-password
  onboarding.tsx             username + 13+ confirmation (signed in, profile incomplete)
  (app)/                     signed-in app: (tabs)/, profile/edit, settings
  auth/callback.tsx          PKCE landing route for OAuth, email confirmation, password reset
src/features/<feature>/      feature code: components, hooks, queries.ts
src/components/ui/           shared UI primitives (AppText, Button, TextField, Screen, …)
src/theme/                   design tokens (palette, type scale, spacing) and fonts
src/i18n/                    i18next setup, locales/<lang>.json, locale-aware formatting
src/lib/                     supabase client, API helper, query client, env, generated DB types
src/ranking/                 pure ranking logic (no React, no I/O)
cloudflare/                  Workers entry and deploy script for the web app (wrangler.jsonc at the root)
assets/brand/                SVG sources of the icon, splash and favicon (PNGs in assets/images/);
  vendor/                    providers' official sign-in marks (rendered as-is, never edited)
scripts/                     render-icons.mjs (brand PNGs) and the function test runner
supabase/migrations/         SQL migrations (the only way to change the schema)
supabase/tests/              pgTAP tests (RLS especially); 000_setup.sql holds test helpers
supabase/functions/          Edge Functions, one folder each, sharing deno.json
supabase/functions/_shared/  shared server code; schemas/ and errors.ts are also imported by the app (@shared/*)
.claude/hooks/               lint-on-edit and typecheck-on-stop hooks for Claude Code
docs/                        PLAN.md and other design docs
```

## Local development

1. `npm install`, then `cp .env.example .env.local` and `cp supabase/.env.example supabase/.env`.
2. `npx supabase start` (Docker), then `npx supabase functions serve` in a second terminal.
3. `npx expo start --web` (or `npx expo start` for a device). `.env.local` points at the local stack by default; a physical device needs your machine's LAN IP instead of 127.0.0.1.

Local email confirmation is off, so sign-up signs you straight in. Emails (password reset) land in Mailpit at http://127.0.0.1:54324.

## Commands

| Task                                           | Command                                                  |
| ---------------------------------------------- | -------------------------------------------------------- |
| Dev server                                     | `npx expo start` (web: `npx expo start --web`)           |
| Web build (server output + Worker entry)       | `npm run web:build`                                      |
| Web build in the Workers runtime, locally      | `npm run web:preview`                                    |
| Deploy web to Cloudflare Workers               | `npm run web:deploy` (needs `npx wrangler login`)        |
| Local Supabase                                 | `npx supabase start` / `npx supabase stop`               |
| Serve Edge Functions locally                   | `npm run functions:serve`                                |
| Reset local DB (applies migrations + seed)     | `npm run db:reset`                                       |
| New migration                                  | `npx supabase migration new <name>`                      |
| Regenerate DB types                            | `npm run db:types`                                       |
| DB / RLS tests                                 | `npm run db:test`                                        |
| App tests                                      | `npm test`                                               |
| Edge Function tests (unit + stack + serve)     | `npm run test:functions`                                 |
| Re-render icon, splash, favicon, sign-in marks | `node scripts/render-icons.mjs` (uses local Chrome)      |
| Edge Function typecheck, lint, format          | `npm run check:functions`                                |
| Typecheck                                      | `npm run typecheck`                                      |
| Lint / format                                  | `npm run lint` / `npm run format`                        |
| App checks CI runs                             | `npm run check`                                          |
| Install an Expo package                        | `npx expo install <pkg>` (picks SDK-compatible versions) |

**After every change, run `npm run typecheck`, `npm run lint` and the relevant tests.** If you touch `supabase/`, also run `npm run db:reset && npm run db:test`, and `npm run check:functions && npm run test:functions` for functions. Never call a change done while any of these fail. The Claude Code hooks lint each edited file and typecheck at the end of a turn, but they don't replace running the tests.

Book provider tests never call live APIs: normalizers run against recorded responses in `supabase/functions/tests/fixtures/`, and CI points `OPENLIBRARY_BASE_URL` at a closed port. To record a new fixture, fetch it once with the app's User-Agent and commit the JSON. Optional Edge Function secrets: `GOOGLE_BOOKS_API_KEY` (enables Google gap-fill), `OPENLIBRARY_USER_AGENT`, `OPENLIBRARY_BASE_URL`.

To check Android locally: `npx expo start --android` with the `spineboard` emulator (Android SDK in `~/Library/Android/sdk`). Inside the emulator `127.0.0.1` is the emulator itself, so point `EXPO_PUBLIC_SUPABASE_URL` at your machine's LAN IP. The emulator's camera shows a test pattern, so barcode scanning needs a phone. Expo Go's file-system API can't read the document picker's cache folder on Android; read picked files with `fetch(uri)`.

Web uses Expo Router's **server output**: every route is rendered on the server per request, then hydrates. Don't touch `window`, `document` or `localStorage` at module scope. `src/app/+html.tsx` is the document, and public routes export `generateMetadata` for link previews (`src/features/share/metadata.ts`, which reads as an anonymous visitor). The web app is hosted on **Cloudflare Workers** (free plan; see PLAN.md §9): `cloudflare/worker.js` runs expo-server's `workerd` adapter, and `dist/client` is served as static assets. The server reads `EXPO_PUBLIC_*` from `process.env` at runtime, so `web:deploy` passes the same values the client is built with. `wrangler dev` reads `.dev.vars` (git-ignored) for them.

Expo changes quickly between SDKs (we're on SDK 58). Check the versioned docs at https://docs.expo.dev/versions/v58.0.0/ before using an Expo API from memory.

## Write path

Clients only ever **read** tables (through RLS). Every write goes:

app → `callFunction('<name>', body)` (src/lib/api.ts) → Edge Function → `withSupabase({ auth: 'user' })` verifies the JWT → Zod `parseBody` → `asWriter(claims, tx => …)` (supabase/functions/_shared/db.ts) → a transaction with `set local role app_writer` and the caller's claims → a function in the `api` schema.

- `app_writer` has write grants, and RLS write policies are `to app_writer` and check `auth.uid()`, so writes are still row-level checked.
- `anon`/`authenticated` have no write grants at all (a pgTAP test enforces this).
- The `api` and `private` schemas aren't exposed by PostgREST. In `api` functions, use `private.uid()`, not `auth.uid()` (app_writer can't use the `auth` schema).
- DB functions raise `private.raise_app_error('<code>')`. Codes live in `_shared/errors.ts` and each one needs an `errors.<code>` string in `en.json` (a test checks this).

Library imports are the one write that runs in steps: the app drives the `import` function (`start`, `add`, `process`, `cancel`) and each row is applied in its own transaction (PLAN §2.4). Imported activity sets `spineboard.importing` for its transaction so the feed triggers skip it; any new feed trigger must check `private.importing()` too.

Files are the one exception to passing bytes through a function: for profile photos, the `avatar` function picks the Storage path and returns a signed upload URL, the client uploads to it, and `avatar` checks the file before recording it (PLAN §2.4). Never add Storage policies that let `anon` or `authenticated` write.

To add a write: Zod schema in `_shared/schemas/`, an `api.*` function plus RLS policies plus grants in a migration, pgTAP tests, an Edge Function, an entry in `supabase/config.jsonc` `functions`, a Deno integration test, and a TanStack mutation in the feature's `queries.ts`.

## Internationalization

- No hard-coded user-facing strings. Add keys to `src/i18n/locales/en.json` and use `t('…')`, which is type-checked. Plurals use i18next `_one`/`_other` keys with `count`.
- Format dates and numbers with `src/i18n/format.ts` (Intl), never by hand.
- Layout must work right-to-left. Use `start`/`end` (`marginStart`, `paddingEnd`, `textAlign: 'auto'`), never `left`/`right`, for anything directional.
- Server errors are codes, never prose. The app translates them.
- To add a language, see the header of `src/i18n/index.ts`. The locale parity test keeps keys and placeholders in sync.

## Security rules (decided, not up for debate)

- All authentication goes through Supabase Auth: email/password, Apple and Google. Never store, hash or handle raw passwords ourselves. Apple sign-in must be offered on iOS because we offer other social logins.
- If we ever store our own API or session tokens, store only a SHA-256 hash, never the token itself.
- Never use MD5 or SHA-1 for anything security-related. (Git's SHA-1 object format is fine and intended.)
- **RLS is enabled on every table, with no exceptions.** Every new table ships in the same migration as its policies and has pgTAP tests proving another user can't read or write what they shouldn't. It also needs explicit `grant select … to anon, authenticated` (and `service_role` privileges): new tables aren't auto-exposed, locally or hosted, and a pgTAP test fails if a public table isn't readable.
- No secrets in the client. Only public values go in `EXPO_PUBLIC_*`: the Supabase URL and anon key, the enabled OAuth providers, and the public web URL share links use. Provider API keys and the service role key live only in Edge Function secrets.
- All writes are validated server-side with Zod (see "Write path" in PLAN.md). Client-side Zod is for UX only and doesn't count as validation.
- Blocks are enforced in RLS: a blocked user can't see the blocker's content, and the reverse holds too. Mutes are a feed and notification filter only.
- Point the Supabase MCP and any agent tooling at the **dev** project only, never production. `.mcp.json` has `supabase-local` (the local stack) and `supabase-dev` (hosted dev project `wqlhdidksfasiegcolhv`, read-only).

## Conventions

- TypeScript strict. No `any` without a comment explaining why.
- Generated DB types live in `src/lib/database.types.ts` (`npm run db:types`). Regenerate after every migration and commit them together (CI fails if they drift).
- Migrations are append-only. Never edit a migration that has been merged.
- SQL style: snake_case and plural table names, `uuid` primary keys (`gen_random_uuid()`), `timestamptz` with `created_at`/`updated_at`, enums as Postgres enums, FKs with explicit `on delete` behavior.
- Server state goes through TanStack Query, with query keys in each feature's `queries.ts`. No ad-hoc fetching in components. Retries and offline behavior are set once in `src/lib/query-client.ts` (the Supabase client's own retries are off), so don't add retries elsewhere.
- Ranking math lives in `src/ranking/` as pure functions with exhaustive unit tests.
- Spoilers are hidden by default anywhere review or comment text appears.
- A screen where people write something uses `useDiscardGuard(dirty, saving)` (src/hooks/use-discard-guard.ts), so closing it asks before losing the text, and waits for a save in progress.
- Lists of someone's books show their cover: select `OWNER_COVER` (`cover:user_cover_id`) and pass it to `toSummary` (src/features/library/queries.ts). A new table or view that lists books needs its own `user_cover_id` overload.
- No dark patterns: no guilt-trip notifications, no pre-checked opt-ins, no contact upload without explicit opt-in, and account deletion is easy to find.
- Accessibility: every touchable has an accessible label, covers have alt text (title + author), and we respect reduced-motion (`useReducedMotion`) and dynamic type. Colors come from the tokens only; add any new pairing to `src/theme/contrast.test.ts` (text 4.5:1, graphics and control outlines 3:1). Control borders use `outline`, never `rule`. Color tokens are named by role; `loved`/`fine`/`disliked` always come with the word or a position. Check layouts at 200% text: things that sit side by side wrap, with `useTextWidth()` (src/hooks/use-text-width.ts) on the text, so they stack instead of splitting words. iOS goes to about 310%.
- Content behind its siblings (`behind`, for the light) inside a view with its own border or background needs `isolate` on that view (src/components/ui/spotlight.tsx), or it can't be tapped on iOS and Android.
- A cover that opens its book uses `useOpenBook()` (src/features/books/open-book.tsx), not `/book/[id]` directly, anywhere signed-out visitors can see it: they can't open the book page.
- Wide web windows: `useWide()` (src/hooks/use-wide.ts) is true from 900px, on web only. The site header then replaces the bottom tabs, and Home, the wall and the book page use the width; every other screen keeps the readable column. Don't measure the window anywhere else.
- States: a query that failed with nothing cached shows `LoadError` (message + Try again), never an empty state or "not found".
- Commits are small and reviewable, one logical change each, written in the imperative mood. Each milestone ends with a short summary of what changed.

## Ask first

- Before adding a paid service, or a major dependency (anything beyond the stack above, or anything with native code).
- Before any change that revisits a decision in "Security rules".
- Never register names, domains or trademarks. The owner handles that.
