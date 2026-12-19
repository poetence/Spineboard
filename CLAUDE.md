# CLAUDE.md

This is the working guide for anyone (human or agent) changing this repo. Keep it current. Any change to the stack, conventions or commands is updated here in the same commit.

## Product

Spineboard is a social book tracker: "Letterboxd for books, with Beli-style ranking."
Users track a personal library, log reads (dates, half-star rating, review), rank the books they've read through pairwise comparisons, and follow friends. It runs on web, iOS and Android from one codebase.

**What sets us apart (keep it front and center):**

1. The pairwise ranking experience. It should be fast, satisfying and honest.
2. A beautiful, cover-forward social feed. Cover art is the hero.

Competitors include Goodreads, StoryGraph, Hardcover, Fable, Margins, Dogear and Pagebound. Differentiate from them instead of copying.

The full plan (data model, screens, milestones, open questions) is in `docs/PLAN.md`.

## Stack

- Expo (React Native) + Expo Router + TypeScript (strict), with web support via react-native-web
- Supabase: Postgres, Auth, Storage, Row Level Security, Edge Functions (Deno)
- Zod for validation, with schemas shared between the app and Edge Functions
- TanStack Query for data fetching and caching
- Jest (jest-expo) + React Native Testing Library for the app. pgTAP (`supabase test db`) for schema and RLS. `deno test` for Edge Functions.
- Book metadata comes from Open Library (primary) and Google Books (gap-fill), cached in our own DB. See PLAN.md for the licensing caveats.

## Layout (target, created in M1)

```
app/                         Expo Router routes (screens only, thin)
src/features/<feature>/      feature code: components, hooks, queries
src/components/              shared UI primitives
src/lib/                     supabase client, query client, theme, utils
src/ranking/                 pure ranking logic (no React, no I/O)
supabase/migrations/         SQL migrations (the only way to change the schema)
supabase/functions/          Edge Functions
supabase/functions/_shared/  code shared with the app, incl. Zod schemas
supabase/tests/              pgTAP tests (RLS especially)
docs/                        PLAN.md and other design docs
```

## Commands

These are available once M1 lands. Until then they are the intended names.

| Task                                       | Command                                        |
| ------------------------------------------ | ---------------------------------------------- |
| Install                                    | `npm install`                                  |
| Dev server                                 | `npx expo start` (web: `npx expo start --web`) |
| Local Supabase                             | `npx supabase start` / `npx supabase stop`     |
| Reset local DB (applies migrations + seed) | `npx supabase db reset`                        |
| New migration                              | `npx supabase migration new <name>`            |
| DB / RLS tests                             | `npx supabase test db`                         |
| App tests                                  | `npm test`                                     |
| Edge Function tests                        | `npm run test:functions`                       |
| Typecheck                                  | `npm run typecheck`                            |
| Lint / format                              | `npm run lint` / `npm run format`              |
| Everything CI runs                         | `npm run check`                                |

**After every change, run `npm run typecheck`, `npm run lint` and the relevant tests.** If you touch `supabase/`, also run `npx supabase db reset && npx supabase test db`. Never call a change done while any of these fail.

## Security rules (decided, not up for debate)

- All authentication goes through Supabase Auth: email/password, Apple and Google. Never store, hash or handle raw passwords ourselves. Apple sign-in must be offered on iOS because we offer other social logins.
- If we ever store our own API or session tokens, store only a SHA-256 hash, never the token itself.
- Never use MD5 or SHA-1 for anything security-related. (Git's SHA-1 object format is fine and intended.)
- **RLS is enabled on every table, with no exceptions.** Every new table ships in the same migration as its policies and has pgTAP tests proving another user can't read or write what they shouldn't.
- No secrets in the client. Only the Supabase URL and anon key go in `EXPO_PUBLIC_*`. Provider API keys and the service role key live only in Edge Function secrets.
- All writes are validated server-side with Zod (see "Write path" in PLAN.md). Client-side Zod is for UX only and doesn't count as validation.
- Blocks are enforced in RLS: a blocked user can't see the blocker's content, and the reverse holds too. Mutes are a feed and notification filter only.
- Point the Supabase MCP and any agent tooling at the **dev** project only, never production.

## Conventions

- TypeScript strict. No `any` without a comment explaining why.
- Generated DB types live in `src/lib/database.types.ts` (`npx supabase gen types typescript --local`). Regenerate after every migration and commit them together.
- Migrations are append-only. Never edit a migration that has been merged.
- SQL style: snake_case and plural table names, `uuid` primary keys (`gen_random_uuid()`), `timestamptz` with `created_at`/`updated_at`, enums as Postgres enums, FKs with explicit `on delete` behavior.
- Server state goes through TanStack Query, with query keys in each feature's `queries.ts`. No ad-hoc fetching in components.
- Ranking math lives in `src/ranking/` as pure functions with exhaustive unit tests.
- Spoilers are hidden by default anywhere review or comment text appears.
- No dark patterns: no guilt-trip notifications, no pre-checked opt-ins, no contact upload without explicit opt-in, and account deletion is easy to find.
- Accessibility: every touchable has an accessible label, covers have alt text (title + author), and we respect reduced-motion and dynamic type.
- Commits are small and reviewable, one logical change each, written in the imperative mood. Each milestone ends with a short summary of what changed.

## Ask first

- Before adding a paid service, or a major dependency (anything beyond the stack above, or anything with native code).
- Before any change that revisits a decision in "Security rules".
- Never register names, domains or trademarks. The owner handles that.
