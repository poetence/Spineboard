# Redesign plan

Chosen by the owner on 2026-12-31 from 12 themes, then 5 blends. The working files are on the owner's design canvas ("Final direction"). This page is what the code is built from.

## The idea

Your books are hung on a gallery wall and lit.

- **Dark mode, "After hours"**: a plum wall with a lamp's glow behind the covers that matter. The higher a book is ranked, the brighter its light.
- **Light mode, "Daylight"**: the same rooms with the blinds open. Pale blush walls, plum type, soft sun instead of lamps, and a plum bar along the bottom.
- **The wall ("Salon")**: ranked books hang together. A bigger cover is a higher rank, and the frame says how you felt.

Rules that keep it honest:

1. Covers bring the color. The chrome is plum, blush and one pink.
2. Pink = loved, violet = fine, blue = disliked, on frames, scores and charts. The word or the position always says it too, never color alone.
3. Light belongs to covers. No glows on buttons, cards or text.
4. Corners are 4px and covers are square-cornered. Only people (avatars), dates and progress tracks are round.
5. A cover always has a thin edge: many real covers are nearly black, or nearly white.

## Tokens

Defined in `src/theme/tokens.ts`, checked by `contrast.test.ts`.

| Token                 | Use                                    | Light                 | Dark                  |
| --------------------- | -------------------------------------- | --------------------- | --------------------- |
| `wall`                | page background                        | `#F6E9F0`             | `#1B1220`             |
| `surface`             | fields, tiles, cards                   | `#FFFFFF`             | `#2A1D31`             |
| `raised`              | secondary buttons, selected segment    | `#FFFFFF`             | `#3A2843`             |
| `track`               | behind a segmented control             | `#EAD6E3`             | `#2A1D31`             |
| `ink` / `mutedInk`    | text / quieter text                    | `#2B1233` / `#6D5272` | `#F7EEF4` / `#BBA8BD` |
| `rule` / `outline`    | dividers (decorative) / control edges  | `#DDC5D6` / `#8E6C91` | `#42304A` / `#8C7593` |
| `accent` / `onAccent` | actions, stars, links / text on accent | `#B51F63` / `#FFFFFF` | `#FF9EC2` / `#2A0E1C` |
| `loved`               | ranking color                          | `#B51F63`             | `#FF9EC2`             |
| `fine`                | ranking color                          | `#7443B5`             | `#C9A3F0`             |
| `disliked`            | ranking color                          | `#3F6699`             | `#7FA6D9`             |
| `success` / `danger`  | messages                               | `#2C6B45` / `#A3261C` | `#8FCFA3` / `#FF8F86` |
| `bar` + `onBar…`      | the tab bar                            | `#2B1233`             | `#1B1220`             |

Type: **Familjen Grotesk** 700 for titles, ranks and scores. **Figtree** 400/500/600 for everything you read or tap. Both are OFL and replace Fraunces and Instrument Sans.

## Steps

Each step is one branch and one pull request that works by itself, so the app can ship after any of them. Every step ends with the usual checks (CLAUDE.md) plus a look at each changed screen in light and dark, on a phone width and on desktop web.

### Step 1: Foundations

Colors, fonts, corners and the shared pieces, which restyles every screen at once without moving anything.

- Rename the tokens by role (its own commit, no visual change), then change their values.
- Swap the fonts and the type scale.
- Shared components: button, segmented control, fields, date picker, toggle, messages, empty state, chips, avatar, stars, tab bar, headers.
- `BookCover`: square corners, thin edge, new shadow, and new cloth colors for books without a cover.
- _Done when_: no old color or font is left in `src/` (native launch art waits for step 4), and every pairing in use passes the contrast test.
- _Not here_: layout changes, glows, the wall.

### Step 2: Ranking and the wall

The two things that set us apart, so they come first.

- `Spotlight`: the glow behind a cover, with a strength from 0 to 1. Uses React Native's own radial gradient (`backgroundImage`), so no new package. It's decorative: hidden from screen readers and ignores touches.
- Rank flow: "How was it?", the comparison, and the placed screen with its neighbours. The existing motion, reduced-motion and announcements stay.
- `RankedWall` replaces the grid on the Ranked tab. The layout is a pure function (books + width → rows of sizes), unit-tested for 1 to 500 books at phone and desktop widths. Sizes shrink over the first dozen, then hold at a size you can still tap (44pt).
- The list stays, with colored scores and headings. The wall becomes the default, since it's the showpiece; the choice is remembered on the device.
- _Risks_: a long wall is a lot of images, so it renders in rows from a virtualized list. Every framed cover needs a label with rank, title, score and feeling.

### Step 3: Home, book and profile

- Home: the newest item is lit and large, the rest are compact rows. Items without a book (follows) and long reviews keep working.
- Book: cover under the light (strength from your score), then your numbers, your actions, reviews. Shelf picker, edition picker and cover choice all stay.
- Covers at their own shape on these large single views, instead of cropped to 2:3. Grids and lists stay 2:3 so rows line up.
- Profile: a small wall on top (five or six best books), then the stats we already have. Chart bars take the band colors.
- "Share your wall": the existing share sheet with a link to the public profile, which gets the wall too. Hidden for private accounts.
- On Android, tab screens leave an empty strip above the tab bar (the bottom safe area is counted twice). Fix it here.
- _Risks_: public profile pages are rendered on the server, so the wall must work without a measured width on first paint.

### Step 4: Search, logging, onboarding, settings, and launch art

- Search, Log tab, log a read, welcome (real covers instead of blocks), username, settings, import, scan, and the small screens (requests, muted, blocked, report).
- App icon, Android layers, splash and favicon from `scripts/render-icons.mjs`, with matching colors in `app.json`.
- Sign in with Apple in Apple's own button style (its white version needs an outline on a light page).
- _Decide with the owner_: which covers the welcome screen shows. Real cover art on a marketing-like screen is a rights question, so the default is our own typographic covers.

### Step 5: Wide web layouts

Today the web app is the phone layout in a 560px column. The design has real desktop screens, which is more than a restyle, so it's separate.

- A header with links instead of the bottom tabs on wide windows, at the same URLs.
- Home, the wall and the book page use the width. Everything else stays in the readable column.
- _Risks_: the server doesn't know the window width, so breakpoints must not cause a flash or a hydration mismatch.

## Open questions

- Launch covers on the welcome screen (step 4).
- Whether friends see the wall by default on your profile, or only the shelves (step 3; the plan assumes the wall).
