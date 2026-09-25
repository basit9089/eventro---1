# Eventra

A modern event discovery, social, and ticketing platform.

People use Eventra to discover parties, seminars, conferences, concerts
and meetups, buy tickets, get digital tickets with QR codes, follow
friends, and review events. Hosts create and manage events, sell
tickets, and scan attendees in. Admins keep the platform safe.

## Status

**Pre-alpha.** Under active construction, one small phase at a time.
Nothing here is usable yet.

## Prerequisites

| Tool | Why |
| --- | --- |
| Git (2.28+) | Version control |
| Node.js (LTS) | Runs the frontend and backend |
| pnpm | Package manager for the monorepo |
| Docker | Local PostgreSQL/PostGIS and Redis (from Phase 2) |

## Getting started

Requires Node 22 (see `.nvmrc`) and pnpm 9.

```bash
# 1. Enable Corepack (ships with Node, activates the pinned pnpm version).
corepack enable

# 2. Install all workspace dependencies.
pnpm install
```

## Useful commands

| Command | What it does |
| --- | --- |
| `pnpm install` | Install dependencies for every workspace package. |
| `pnpm lint` | Run ESLint across the monorepo. |
| `pnpm lint:fix` | Same, but auto-fix safe issues. |
| `pnpm format` | Format everything with Prettier. |
| `pnpm format:check` | Check formatting without writing (used by CI). |
| `pnpm typecheck` | Type-check every workspace package that has a `typecheck` script. |

## UI system

The frontend's design tokens and base components live under
`apps/web/src/`. Tailwind v4 uses CSS-first configuration, so tokens
are defined in `src/app/globals.css` rather than a
`tailwind.config.js`.

### Design tokens

Semantic, not palette-based. A component uses `bg-surface` or
`text-muted-foreground`; it never uses `bg-neutral-100`.

| Token | Purpose |
| --- | --- |
| `background` / `foreground` | Page background and default text. |
| `surface` / `surface-foreground` | Cards, inputs, elevated panels. |
| `muted` / `muted-foreground` | Secondary backgrounds and secondary text. |
| `border` | Dividers and input outlines. |
| `primary` / `primary-hover` / `primary-foreground` | Brand actions. |
| `danger` / `danger-hover` / `danger-foreground` | Destructive actions and errors. |
| `success` / `success-foreground` | Confirmation states. |

Dark mode is driven by `prefers-color-scheme`. There is **no toggle
UI** yet — a persistent toggle is a real feature that needs user
state, and it will arrive with auth (Phase 32). For now, the
operating system decides.

Because dark mode is a *value* swap, no component ever writes
`dark:` variants. If you find yourself reaching for `dark:bg-...`,
add a token instead.

### Layout primitives

- `<Container>` — centred content wrapper with consistent padding.
- `<Stack direction="row|col" gap="sm|md|lg">` — flex layout with a
  fixed set of gaps.

Anything more expressive uses raw Tailwind classes. The two
primitives exist so that the same three gaps and the same max width
are used everywhere without anyone re-deciding.

### Components

`Button`, `Input`, `Card`, `Badge`. Each accepts native HTML props
and a `className` that merges correctly with the built-in styles.

`buttonClasses(variant, size)` returns the class string without
rendering a button, so links that should look like buttons
(`<Link className={buttonClasses('primary')}>`) stay visually
consistent.

### Preview route

`http://localhost:3000/ui` renders every primitive. Not linked from
anywhere. Toggle your OS theme and reload to check both schemes.

### App shell

Every page renders inside the same shell: a sticky header, the page
content, and a footer.

| File | Purpose |
| --- | --- |
| `components/layout/nav-links.tsx` | `NAV_LINKS`, `AUTH_LINKS`, and `HEADER_HEIGHT_CLASS`. One source of truth for "what the nav is". |
| `components/layout/header.tsx` | Server Component. Sticky top bar: wordmark, primary nav, auth actions (desktop). |
| `components/layout/mobile-nav.tsx` | Client Component. Hamburger + drawer holding nav and auth (mobile). |
| `components/layout/footer.tsx` | Server Component. Static bottom bar. |

On `md` and up, the header shows nav links and auth buttons inline.
Below that breakpoint they collapse into a hamburger; the drawer it
opens contains the same links plus the full-width auth buttons.

Routes so far:

| Route | Kind |
| --- | --- |
| `/` | Discovery list |
| `/ui` | UI primitives preview (not linked) |

## Frontend API access

The web app talks to the backend through **one path**: a Next.js
route handler at `/api/events` that proxies to the backend.

```
Browser  ──▶  GET /api/events        (same origin, no CORS)
Next.js  ──▶  GET {API_URL}/events   (server-to-server)
NestJS   ──▶  response
```

Why proxy rather than calling the API directly from the browser:

- **No CORS.** The browser only talks to the frontend origin.
- **No API URL in the client bundle.** The URL is server-only.
- **Cookies just work** when auth arrives (Phase 32), because
  everything is on one origin.

### Configuration

`API_URL` lives in `apps/web/.env.local` (git-ignored). Copy
`apps/web/.env.example` and adjust:

```bash
cp apps/web/.env.example apps/web/.env.local
```

For local development, the value is `http://localhost:3001`.

The variable has **no** `NEXT_PUBLIC_` prefix, so it is never
included in the browser bundle. Only Server Components and the route
handler read it.

### Where types come from

The web app defines its own copies of the API response shapes in
`apps/web/src/lib/types.ts`. They mirror the interfaces in
`apps/api/src/events/events.service.ts` and are duplicated for the
moment; a future phase lifts the shared ones into
`@eventra/shared`. If a shape drifts, the mismatch surfaces as a
runtime error on first render.

### Current routes

| Route | Kind | Purpose |
| --- | --- | --- |
| `/` | Page (Server) | Discovery list. Reads `q`, `category`, `tag` from the URL. |
| `/search` | Page (Server) | Search results for `?q=`, `?category=`, `?tag=`. |
| `/events/[code]` | Page (Server) | Event detail. |
| `/api/events` | Route handler | Proxy to the backend `GET /events`. |
| `/ui` | Page | Development preview of UI primitives. |

### Event cards

The card component (`components/events/event-card.tsx`) is the
most-repeated visual element in the app. It renders one
`EventSummary` and is presentational — no state, no fetching.

What it handles:

- **Cover image.** `CoverImage` locks a 16:9 aspect ratio, lazy-loads
  with `loading="lazy"`, and falls back to the event's first letter
  when the URL is missing or fails to load. The fallback background
  is one of three intensities of the brand colour, deterministically
  chosen from the title, so a grid of cards without images still
  reads as a system rather than a wall of grey.
- **Multi-day events.** A single-day event shows
  `"Sat, 15 Nov · 19:00"`. A multi-day event shows
  `"Fri, 15 Nov – Sun, 17 Nov"`. The date range is computed in the
  event's own timezone, so an event crossing midnight in Lagos is
  correctly labelled even for a viewer in another region.
- **Tags.** The first two tags render as chips; a `+N` label appears
  when there are more. This is a hint, not a filter — clicking a tag
  is Phase 31.
- **Distance.** When the event list was fetched with a nearby query,
  `distanceMeters` renders as `"450 m away"` or `"1.2 km away"`.
  Otherwise the slot is absent.

Deliberately absent (with reasons):

| Feature | Arrives in |
| --- | --- |
| Price / "Free" badge | Phase 33b — no price data in `EventSummary` until tickets exist. |
| Host name | Phase 47 — no display name in the API response until Profiles exist. |
| Status badge (DRAFT, CANCELLED) | Phase 58 — discovery only returns PUBLISHED. |
| Save / Interested buttons | Phases 50/51 — endpoints do not exist. |
| Clickable tags | Phase 31 — nested interactive elements inside a card link need a structural decision. |

### Event detail page

`/events/[code]` renders a single event from `GET /events/by-code/:code`.
It is a Server Component: the fetch happens server-to-server, the page
renders on the server, and the browser receives HTML. No client
JavaScript fetches the event.

Three states:

| State | Result |
| --- | --- |
| Event found and viewable | Full detail page. |
| Event not found **or** not viewable | `404` via `notFound()`, rendering `app/not-found.tsx`. The API returns the same status for both — a private event's existence is not leaked (Phase 15). |
| API unreachable | A friendly error card with a link back to discovery. Not a 500. |

**Metadata.** `generateMetadata` runs before the page renders and sets
the browser tab title, description, and Open Graph image from the
event. `React.cache` memoizes the fetch so `generateMetadata` and the
page share one API request.

**Viewer context is not visible yet.** The API returns
`event.viewer.canManage` (Phase 16), and the detail page has a slot
for owner/admin actions. That slot renders nothing today because the
frontend's fetch is anonymous — no session cookie is being sent.
Phase 32 (Auth UI) forwards the session and the slot becomes live.

### Search

The search box lives in the header (desktop) and at the top of the
mobile drawer. Submitting it navigates to `/search?q=<term>`, which
renders results using the same list component as the home page.

`/` and `/search` both call the same API endpoint
(`GET /events?q=…`) and render the same `EventsSection`. The
difference is presentation: the home page is a browse experience with
its own title; the search page is scoped to a term, shows "Results
for 'term'", and has its own empty state ("No events match").

**Behaviour:**

- **Input prefill.** The box shows the current `?q=` value on
  navigation. Navigating between `/search?q=a` and `/search?q=b`
  updates the input; typing into the input does not touch the URL
  until you submit.
- **No term.** `/search` with no `q` shows a prompt and does not
  call the API.
- **No results.** The list renders the search-specific empty state
  with a link back to discovery.
- **No JavaScript.** The form falls back to a native GET submission
  that reaches the same URL.

**Not yet present:** live suggestions, recent searches, filters on
the search page (Phase 31), sort options in the search UI (Phase 31).

### Filter bar

`components/events/filter-bar.tsx` renders the discovery filters.
It appears on both `/` and `/search` — the same component, driven by
the same URL parameters.

**The URL is the single source of truth.** Every control reads its
current value from `useSearchParams` and writes changes back via
`router.push`. There is no local state that could drift from the URL.

**Cursor handling.** Any filter change deletes the `cursor`
parameter before navigating. Phase 24's contract requires this: a
cursor is valid for exactly one query, and the server rejects a
mismatched one with a `400`. The client's job is simply not to send
a stale one.

**Present in this phase:**

| Control | API parameter | Notes |
| --- | --- | --- |
| Sort tabs | `sort` | `date` (default) or `newest`. |
| Category chips | `category` | One chip per seeded category, plus "All". |
| Clear filters | — | Appears only when a filter is active. Preserves `q` on the search page. |

**Absent, and where they land:**

| Control | Arrives in | Why not now |
| --- | --- | --- |
| Tag chips | Phase 31b | Simple follow-on; kept separate to keep this phase small. |
| Date range | Phase 31b | Needs two date inputs and cross-field validation. |
| Sort by distance | Phase 31b | Requires `lat`/`lng`, which the location button in 31b supplies. |
| "Use my location" | Phase 31b | Needs `navigator.geolocation` and its permission flow. |

**Default sort.** When `sort` is absent from the URL, the API
returns results in `date` order. The `date` tab is selected when
`sort` is missing, so the display matches the behaviour without
needing to write `sort=date` into the URL — a cleaner URL that
still behaves as expected.

## Environment variables

Copy the template and fill in your own values:

```bash
cp .env.example .env
```

- `.env` is **git-ignored**. Never commit it.
- `.env.example` is **committed** and contains only placeholders.
- Never put a real secret in a source file, and never expose a secret
  key to the frontend.

## Continuous integration

Every pull request into `develop` or `main` runs the workflow in
`.github/workflows/ci.yml`. It installs dependencies with a frozen
lockfile, then runs:

- `pnpm lint`
- `pnpm format:check`
- `pnpm typecheck`

All three must pass before a PR is mergeable (enforced by branch
protection — see the repo's Settings → Branches).

To reproduce CI locally before pushing:

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm format:check
pnpm typecheck
```

If `format:check` fails, run `pnpm format` and commit the result.

## Local infrastructure

Eventra runs on PostgreSQL (with PostGIS) and Redis. Locally, both run
in Docker via `docker-compose.yml`.

```bash
# Start the stack in the background.
pnpm infra:up

# Follow the logs.
pnpm infra:logs          # Ctrl+C to stop following, containers keep running.

# Stop the stack (data is preserved).
pnpm infra:down

# Stop and wipe all local data (nuclear option).
docker compose down -v
```

### Connection details

| Service | Host | Port | Credentials |
| --- | --- | --- | --- |
| PostgreSQL | `localhost` | `5432` | user/password/db: `eventra` |
| Redis | `localhost` | `6379` | no password |

These are **local-only throwaways**, not secrets. The real values live
in `.env`, which is git-ignored. Production credentials are configured
during deployment.

### JWT secret

`JWT_SECRET` signs every access token. If it is missing or set to a
known placeholder (`"jwt secret"`, `"secret"`, `"changeme"`), the API
refuses to start.

Generate one and paste it into `.env`:

```bash
openssl rand -base64 48
```

The value is local to your machine. Never commit it, and never reuse
it across environments — production gets its own, set during
deployment (Phase 71).

### Refresh tokens

Access tokens expire in 15 minutes. Refresh tokens expire in 7 days
and are **rotated on every use**: presenting a refresh token revokes
it and returns a new one, in the same "family".

If a token from an old rotation is ever presented again, the API
treats it as a possible theft signal and revokes **every** token in
that family — including the legitimate client's. Both parties are
forced to log in again; only the real user can.

Refresh tokens are stored as SHA-256 hashes. The plaintext is only
ever held by the client and is never written to the database or logs.

### Password policy

Passwords are hashed with **bcrypt at cost 12**. The policy is:

- At least **8 characters**.
- At most **72 characters** (bcrypt truncates beyond this — a longer
  password would silently be treated as its first 72 bytes).
- **Not on the common-password blocklist.** The list lives in
  `apps/api/src/auth/password/common-passwords.ts` and includes the
  well-known offenders (`password123`, `qwerty`, `12345678`, ...).
  The check is case-insensitive and strips trailing digits, so
  `Password123` is caught too.
- **No complexity rules** (no "must contain an uppercase letter and a
  symbol"). NIST SP 800-63B recommends against them: they push users
  toward predictable patterns like `Password1!` without meaningfully
  increasing entropy.

**Rehash-on-login.** If the bcrypt cost in `BCRYPT_ROUNDS` is raised
in a future phase, existing users keep logging in with their old
hashes. On their next successful login, the hash is silently rehashed
with the new cost and the row is updated. No password reset is
required, and no user sees a difference.

## Database (Prisma)

Eventra uses [Prisma](https://www.prisma.io/) to talk to PostgreSQL.
The schema lives at `apps/api/prisma/schema.prisma`.

### How the connection string is loaded

`.env` lives at the **repo root**. The Prisma CLI and the API both
read it from there:

- **Prisma CLI** — every `prisma:*` script in `apps/api/package.json`
  is wrapped with `dotenv -e ../../.env --`, which loads the root
  `.env` before Prisma runs.
- **Runtime** — `apps/api/src/main.ts` calls `dotenv.config()` with an
  explicit path to the repo-root `.env` before NestJS boots, so the
  connection string is present before `PrismaClient` is constructed.

### Common commands

Run these from the repo root:

```bash
pnpm --filter @eventra/api prisma:validate    # check schema.prisma for errors
pnpm --filter @eventra/api prisma:format      # format schema.prisma
pnpm --filter @eventra/api prisma:generate    # regenerate the Prisma Client
pnpm --filter @eventra/api prisma:studio      # open Prisma Studio (GUI)

# Prove the database connection works (exit 0 == success).
echo "SELECT 1;" | pnpm --filter @eventra/api prisma:ping
```

### Adding a model

Never hand-write migrations. Edit `schema.prisma`, then run (from
the repo root):

```bash
pnpm --filter @eventra/api prisma:migrate --name add_something
```

Migrations live in `apps/api/prisma/migrations/` and are **committed**.
They are the source of truth for what the database looks like in every
environment — dev, CI, and production all run the same migration files.

### Verifying the database works

After a fresh clone, a schema change, or a suspicious error, run:

```bash
pnpm --filter @eventra/api prisma:smoke
```

It creates a temporary user, reads it back, updates it, deletes it,
and reports success. The database is left exactly as it found it.

## Domain models

The Prisma schema in `apps/api/prisma/schema.prisma` defines the
Eventra domain. The core models:

| Model | Purpose |
| --- | --- |
| `User` | Authentication record. Role: USER, HOST, or ADMIN. |
| `RefreshToken` | Long-lived credential for `POST /auth/refresh`. Stored as SHA-256 hashes. |
| `EventCategory` | Curated list of categories (Parties, Seminars, ...). |
| `Event` | The core domain object. Owned by a host, belongs to one category. |

`Event` carries the fields from §10 of the spec: title, description,
cover image, category, tags, start/end times, timezone, venue and
coordinates, visibility (public/private/unlisted), lifecycle status
(draft/published/cancelled), minimum age, and rules.

### Geospatial (PostGIS)

Eventra uses the **PostGIS** extension on PostgreSQL for spatial
queries. The `events` table has a `location geography(Point, 4326)`
column, kept in sync with `latitude` / `longitude` by a database
trigger.

- **SRID 4326** is WGS84 — the standard for latitude/longitude
  coordinates. PostGIS uses `(X, Y) = (longitude, latitude)` order.
- **The trigger fires on every INSERT and UPDATE.** Application code
  never writes `location` directly; it is always derived from
  `latitude` / `longitude`.
- **A GiST index** on `location` supports the `<->` operator
  (nearest-neighbor, used by Phase 22's distance sort) and `&&`
  (bounding-box, used by the radius filter).
- **Prisma sees the column as `Unsupported`** and will never select
  it. Spatial data is only available through `$queryRaw` in the
  service layer.

Verify the setup at any time:

```bash
pnpm --filter @eventra/api prisma:postgis-smoke
```

The script creates two events with known coordinates, verifies the
trigger populated their locations, checks that `ST_Distance` returns
the expected value, and confirms the trigger recomputes `location`
after an update. The database is left exactly as it found it.

### Seed data

Starter categories are seeded from `apps/api/prisma/seed.mjs`. Run:

```bash
pnpm --filter @eventra/api prisma:seed
```

Idempotent — safe to run any number of times. Production runs it once
after `prisma migrate deploy`.

### Event creation

`POST /events` creates a new event in `DRAFT` status owned by the
authenticated host. The `hostId` is taken from the access token —
never from the request body — and the DTO rejects any request that
includes a `hostId` field.

A 5-digit `code` is generated at creation and used for shareable
direct links (`/e/48213`). Codes are random (not sequential) so
unlisted events cannot be enumerated. Collisions are retried up to
five times before the endpoint returns `500`.

Timezones are validated against Node's built-in IANA database.
`endAt` must be strictly after `startAt`. Tags are stored lowercase,
trimmed, deduplicated, and capped at 20 per event.

### Editing and ownership

`PATCH` and `DELETE` on `/events/:id` require the caller to be the
event's host, or an `ADMIN`. A `HOST` trying to modify another host's
event gets `403 Forbidden`; a missing event returns `404`.

Immutable fields are not on the update DTO, so any request that tries
to include `id`, `code`, `hostId`, `status`, `createdAt`, or
`updatedAt` is rejected with `400` before the handler runs.

Status changes go through their own endpoint — `POST /events/:id/publish`
— which enforces the DRAFT → PUBLISHED transition and its rules
(e.g. `startAt` must be in the future). Generic PATCH does not accept
`status`.

`DELETE` is currently a hard delete. Once tickets exist (Phase 33+),
this must change to a soft-cancel (`status = CANCELLED`) so buyers are
not stranded — flagged for that phase.

### Read visibility

Three visibility values are supported (`PUBLIC`, `PRIVATE`, `UNLISTED`)
and two lifecycle states gate them (`DRAFT`, `PUBLISHED`,
`CANCELLED`). The rules, enforced in `event-visibility.policy.ts`:

| Viewer | DRAFT | PUBLISHED PUBLIC | PUBLISHED UNLISTED | PUBLISHED PRIVATE | CANCELLED |
| --- | --- | --- | --- | --- | --- |
| Owner or admin | ✅ | ✅ | ✅ | ✅ | ✅ |
| Anyone else | ❌ 404 | ✅ | ✅ | ❌ 404 | ✅ |

- **Cancelled events are visible.** A bookmarked link should show a
  cancellation notice, not a 404.
- **Private events are only visible to their host and admins** until
  the invitation system exists. This is a deliberate deferral, not an
  oversight — the policy module is where the invite check will go.
- **Denied reads return `404`, not `403`.** Non-owners must not be
  able to distinguish "this event doesn't exist" from "this event
  exists but you can't see it". This differs from management routes,
  where a wrong-owner attempt correctly returns `403`.
- **Optional auth is not a soft auth check.** If a client supplies a
  bearer token and it is invalid, the API returns `401` even on these
  routes. The client should refresh and retry.

### Listing and pagination

`GET /events` returns published public events whose **end time** is
still in the future, ordered by start time ascending. This is
cursor-based, not offset-based:

```bash
# First page.
curl 'http://localhost:3001/events?limit=20'

# Next page.
curl 'http://localhost:3001/events?limit=20&cursor=<nextCursor from previous response>'
```

Response shape:

```json
{
  "items": [ /* EventSummary objects */ ],
  "nextCursor": "eyJ..."   // null when no more results
}
```

Why cursor and not offset: offset pagination (`?page=2`) shifts rows
whenever a new event is published mid-scroll, causing users to see
duplicates or miss events. Cursor pagination is stable under
insertion and uses the `(status, visibility, startAt)` index from
Phase 11 efficiently.

The cursor is **opaque**. Its format is a server-side detail; clients
must pass it back verbatim and discard it whenever they change any
other query parameter.

`EventSummary` (used in lists) is smaller than `EventResponse` (used
for a single event). It omits `description`, `rules`, `minimumAge`,
timestamps, and viewer context — none of which a card needs, and all
of which would make a single list response many times larger.

### Search

Pass `?q=<terms>` to search the discovery list. Powered by PostgreSQL
full-text search on a weighted `tsvector` column (`title` weight A,
`description` weight B) with a GIN index for speed.

The query language is Postgres's `websearch_to_tsquery`, which
understands:

```text
afrobeats lagos       both terms must appear (AND)
"live band"           exact phrase
afrobeats -cover      afrobeats, but exclude "cover"
afrobeats or amapiano either term
```

Search is a **filter**, not a sort. Results are returned in the same
`(startAt, id)` order as the unfiltered discovery list, so a search
for "afrobeats" shows the soonest upcoming afrobeats events first.
Relevance-ranked results are a possible future option (`sort=relevance`),
not the current behaviour.

Search composes with cursor pagination. The cursor is the same format
as the non-search case, so a client can page through search results
exactly as it pages through the discovery list. When the search term
changes, discard the cursor.

An empty or whitespace-only `q` is treated as "no search" — the
request returns the normal discovery list.

### Filters

`GET /events` accepts the following filter parameters. All combine
as AND — an event must match every filter supplied.

| Parameter | Example | Behaviour |
| --- | --- | --- |
| `q` | `?q=jazz` | Full-text search on title + description (Phase 18). |
| `category` | `?category=parties` | Exact slug match. Case-insensitive. **Unknown slugs return `400`.** |
| `tag` | `?tag=afrobeats` | Membership in `events.tags`. Case-insensitive (tags are stored lowercase). **Unknown tags return an empty list.** |
| `from` | `?from=2026-10-01` | Events whose **start time** is on or after this instant (inclusive). |
| `to` | `?to=2026-11-01` | Events whose **start time** is on or before this instant (inclusive). |
| `lat` + `lng` | `?lat=6.4281&lng=3.4219` | Restricts to events within `radius` metres of the point. Both must be supplied together. |
| `radius` | `?lat=6.4281&lng=3.4219&radius=5000` | Radius in metres. Default 50000, max 500000. Requires `lat`/`lng`. |
| `sort` | `?sort=newest` | Result ordering: `date` (default), `newest`, `distance`. See Sorting below. |

Examples:

```bash
# Events starting on or after October 1st 2026 (UTC).
curl 'http://localhost:3001/events?from=2026-10-01'

# Events starting in the whole of October 2026 (UTC).
# Note the exclusive-looking "to" - see below.
curl 'http://localhost:3001/events?from=2026-10-01&to=2026-11-01'

# Concerts tagged live, matching "jazz", starting in October.
curl 'http://localhost:3001/events?category=concerts&tag=live&q=jazz&from=2026-10-01&to=2026-11-01'
```

**Date semantics**

- `from` and `to` filter on **`startAt`**, not `endAt`. "Events in October"
  means events that *start* in October, not events that overlap it.
- Both bounds are **inclusive**: an event starting exactly at `to`
  is included.
- Times are interpreted in **UTC**. A bare date like `2026-10-01`
  means `2026-10-01T00:00:00.000Z`.
- A bare date as `to` means **midnight UTC**, so
  `?to=2026-10-31` **excludes** events starting at 10:00 on Oct 31st.
  To include all of October 31st, send `?to=2026-11-01`.
- To filter by the user's local timezone, the client converts first:
  Lagos (UTC+1) "start of October 1st" is `2026-09-30T23:00:00Z`.

Filters compose with cursor pagination. When any filter changes,
discard the cursor.

### Nearby events

Pass `?lat=` and `?lng=` (WGS84 decimal degrees) to restrict results
to events within a radius of that point. `?radius=` is in **metres**
and defaults to 50 000 (50 km); the maximum is 500 000 (500 km).

```bash
# Events within 5 km of downtown Lagos.
curl 'http://localhost:3001/events?lat=6.4281&lng=3.4219&radius=5000'

# Combine with other filters.
curl 'http://localhost:3001/events?lat=6.4281&lng=3.4219&radius=10000&category=parties&from=2026-10-01'
```

**Validation rules**

- `lat` and `lng` must be supplied together. Sending one alone returns `400 lat and lng must be provided together.`
- `radius` requires `lat`/`lng`. Sending it alone returns `400 radius requires lat and lng.`
- Coordinates are validated against the standard latitude (-90..90) and longitude (-180..180) ranges.

**Behaviour**

- Filtering is by straight-line distance on the WGS84 ellipsoid,
  computed by PostGIS `ST_DWithin` (GiST-accelerated).
- Events without coordinates (`location IS NULL`) are excluded.
- **Sort order is unchanged**: `startAt, id` ascending. Nearby is a
  *filter*, not a sort. Callers who want nearest-first sort will use
  `?sort=distance` (see Sorting below).
- The **`EventSummary` response includes `distanceMeters`** when
  lat/lng were supplied, and `null` otherwise. The value is the
  straight-line distance from the reference point to the event, in
  metres, on the same ellipsoid PostGIS uses for filtering.

Filters compose with cursor pagination as with every other filter.
When lat, lng, radius, or any other filter changes, discard the
cursor.

### Sorting

`?sort=` selects the order of the result set. All three sorts keep
`endAt > now()` (the event must still be live) and the PUBLISHED +
PUBLIC scoping from the discovery feed, so a sort can never leak a
past, private, or draft event.

| Value | Ordering | Meaning |
| --- | --- | --- |
| `date` (default) | `startAt` ASC, `id` ASC | "When can I go?" — the ordering every earlier phase used. |
| `newest` | `publishedAt` DESC, `id` ASC | "What was just announced?" Most recently published first. |
| `distance` | distance from the point ASC, `id` ASC | "What's closest?" Nearest to `lat`/`lng` first. |

Details:

- **`newest`** orders by `publishedAt` — the UTC instant the event
  was first published (null while a draft). The discovery scope only
  contains PUBLISHED events, so no null `publishedAt` can slip in;
  the `(status, visibility, publishedAt)` index backs the order.
- **`distance`** orders by the WGS84 straight-line distance from
  `lat`/`lng`, computed by PostGIS `ST_Distance` — the same
  ellipsoid used by nearby filtering. It is a *sort*, not a filter:
  the result set is still scoped by `radius` and every other filter.
  It requires `lat` and `lng`; sending it without them returns
  `400 sort=distance requires lat and lng.` If supplied, every
  summary carries `distanceMeters`.
- An unsupported sort (e.g. `?sort=popular`) returns `400` with a
  message that lists the supported values. `popular` is deliberately
  absent: there is no engagement data to rank by yet, and returning
  it would silently fall back to some arbitrary order.

```bash
# Most recently published first.
curl 'http://localhost:3001/events?sort=newest'

# Nearest first, within 5 km of downtown Lagos.
curl 'http://localhost:3001/events?sort=distance&lat=6.4281&lng=3.4219&radius=5000'

# Sort composes with the search and date-range filters.
curl 'http://localhost:3001/events?q=jazz&from=2026-10-01&sort=newest'
```

When the sort (or any filter) changes, discard the cursor — a cursor
issued under one sort is not meaningful under another.

### Pagination contract

Every paginated response looks like:

```json
{ "items": [ ... ], "nextCursor": "eyJ..." }
```

`nextCursor` is `null` when there are no more results. Pass the
previous response's value as `?cursor=` to fetch the next page.

**The cursor is valid for exactly one query.** It encodes:

- the active sort key,
- the position within that sort,
- the row id used for tie-breaking,
- a fingerprint of the filter set (search term, category, tag, date
  range, nearby reference point).

The server verifies the sort and the fingerprint on every request.
If either does not match, the request fails:

| Error message | Meaning |
| --- | --- |
| `Invalid cursor.` | Malformed, or issued by an older version of the API. |
| `Cursor does not match the active sort.` | Same filters, different `sort=`. |
| `Cursor does not match the active filters.` | Same sort, different `q`, `category`, `tag`, `from`, `to`, `lat`, `lng`, or `radius`. |

**Client rule:** discard the cursor whenever any query parameter
other than `limit` changes. Changing `limit` mid-scroll is allowed —
page size is not part of the cursor.

**Not part of the fingerprint:**

- `limit` — page size may change freely.
- The order of query parameters in the URL — only their resolved
  values matter.
- Cosmetic differences that resolve to the same value:
  `?category=Parties` and `?category=parties` produce the same
  fingerprint; a whitespace-padded `q` is trimmed before
  fingerprinting.

### Cursor format (v3)

As of Phase 24, the cursor is
`base64url("<sort>|<value>|<id>|<fingerprint>")`. This is a
backwards-incompatible change from v2 (Phase 23) and from v1
(Phase 17). Older cursors fail with `400 Invalid cursor.` — a
clean pre-launch break, since a client should never cache a cursor
across a parameter change anyway.

### Deferred: free/paid and price range filters

§12 also lists **free/paid** and **price range** as discovery
filters. These are **not implemented yet** because `Event` has no
price information — prices live on `TicketType`, which arrives in
Phase 33.

A price filter added now would have to guess at data that does not
exist: "free" would either be trivially true for every event (no
tickets yet) or trivially false for every event (nothing is
explicitly free). Both are wrong.

These filters will land in a dedicated phase — **Phase 33b, "Price
filters on discovery"** — immediately after the ticket-type model
exists. The DTO, the service paths, and the raw SQL are already
structured to accept them as additional fragments; no refactor will
be needed at that point.

### Taxonomies

```bash
curl 'http://localhost:3001/categories'
# { "items": [ { "id": "...", "name": "Parties", "slug": "parties" }, ... ] }

curl 'http://localhost:3001/tags'
# { "items": [ { "tag": "afrobeats", "eventCount": 42 }, ... ] }
```

`/tags` reflects only **live public events** (published, public,
future end time) — the same rule as discovery. Cancelled, past, and
unlisted events do not contribute tags.

### Tags remain a `String[]` column

Tags are stored as a Postgres `text[]` on `events`, with a GIN index.
There is deliberately **no `Tag` model**. See Phase 19's design note
in the codebase for the full reasoning; the summary is that none of
the capabilities a `Tag` model would add (renaming, metadata, tag
pages, foreign-key integrity) are on the roadmap, and the current
design handles every query the API needs.

### Viewer context

Every `EventResponse` includes a `viewer` object:

```json
{
  "viewer": {
    "isOwner": false,
    "isAdmin": false,
    "canManage": false
  }
}
```

- `isOwner` — the authenticated caller is the event's host.
- `isAdmin` — the authenticated caller has the `ADMIN` role.
- `canManage` — shorthand for `isOwner || isAdmin`. When true, the
  caller may call `PATCH`, `DELETE`, and `POST /publish` on this event.

All three are `false` for anonymous callers. The values are computed
from the access token, never from the request body — there is no way
for a client to *claim* a relationship it does not have.

### publishedAt

`publishedAt` is null while an event is a `DRAFT`. It is set exactly
once by `POST /events/:id/publish` and never changed afterwards, so
it always reports when the event first went live. This is distinct
from `createdAt` (when the draft was created) and `updatedAt` (when
the row was last edited).

Used by the "Newest" sort in Phase 23 and by any UI that shows
"published N days ago".

## API endpoints

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/health` | none | Uptime / smoke check. Marked `@Public()`. |
| GET | `/events` | none | Public discovery list. Query: `limit`, `cursor`, `q`, `category`, `tag`, `from`, `to`, `lat`, `lng`, `radius`, `sort`. Returns `{ items, nextCursor }`. |
| GET | `/categories` | none | List of event categories, in sort order. |
| GET | `/tags` | none | Top 100 tags used by live public events, with counts. |
| POST | `/auth/register` | none | Body: `{ email, password }`. Returns `{ id, email, role, createdAt }`. Role is always `USER`. |
| POST | `/auth/login` | none | Body: `{ email, password }`. Returns `{ user, accessToken, refreshToken }`. |
| POST | `/auth/refresh` | none | Body: `{ refreshToken }`. Returns a fresh `{ user, accessToken, refreshToken }`. |
| POST | `/auth/logout` | none | Body: `{ refreshToken }`. Returns `204`. |
| GET | `/auth/me` | Bearer | Returns the current user. |
| POST | `/auth/become-host` | Bearer | Upgrades the caller from USER to HOST. Idempotent. Returns the updated user. |
| GET | `/admin/users` | Bearer + ADMIN role | Returns the most recent 100 users. |
| POST | `/events` | Bearer + HOST/ADMIN | Create a DRAFT event. `hostId` from the token. |
| PATCH | `/events/:id` | Bearer + owner HOST/ADMIN | Partial update. Fields: title, description, categoryId, startAt, endAt, timezone, coverImageUrl, tags, venueName, address, latitude, longitude, visibility, minimumAge, rules. |
| DELETE | `/events/:id` | Bearer + owner HOST/ADMIN | Hard delete. Returns `204`. |
| POST | `/events/:id/publish` | Bearer + owner HOST/ADMIN | DRAFT → PUBLISHED. Idempotent. |
| GET | `/events/:id` | Optional bearer | Returns the event if the caller may see it. Denied reads return `404` (same as missing). |
| GET | `/events/by-code/:code` | Optional bearer | Same rules, looked up by 5-digit code. |

## Authentication model

**Default-deny.** `JwtAuthGuard` and `RolesGuard` are registered
globally in `AppModule`. Every route in the application requires a
valid access token unless it is explicitly marked `@Public()`.

Adding a new endpoint therefore requires a conscious decision:

- **No decorators:** the route requires authentication.
- **`@Public()`:** the route is reachable without a token. Every use
  should be justified in a comment.
- **`@Roles(ADMIN)`:** the route requires authentication *and* the
  user's role must be in the list.

A `@Public()` route that also has `@Roles()` will deny — `RolesGuard`
sees no user and returns 403. That combination is a bug in the
controller; it is caught at request time rather than silently
permitted.

Role changes take effect for a client when their access token is
refreshed (at most 15 minutes after the change). This is the standard
trade-off of stateless JWTs and is why access-token lifetimes are
short.

### Becoming a host

Any authenticated user can call `POST /auth/become-host` to gain the
`HOST` role. It is idempotent and never downgrades an `ADMIN`.

Host-only routes use the `@HostOnly()` decorator, which is shorthand
for `@Roles(HOST, ADMIN)`. It answers **"is this user a host?"** — it
does *not* answer **"does this user own this specific event?"**.
Ownership is a per-resource check performed in the service layer and
introduced in Phase 13 (Create event).

After promoting yourself, the current access token still carries the
old role. Call `POST /auth/refresh` to obtain a token that reflects
the new one. This is the standard role-in-token trade-off described
in the "Authentication model" section above.

## Branch model

| Branch | Purpose |
| --- | --- |
| `main` | Production. Only receives merges from `develop` at release time. |
| `develop` | Integration branch. All finished work lands here. |
| `feat/<short-name>` | A new feature, e.g. `feat/event-search` |
| `fix/<short-name>` | A bug fix, e.g. `fix/duplicate-webhook` |
| `chore/<short-name>` | Tooling, config, docs, e.g. `chore/ci-workflow` |

**Rules**

1. Never commit directly to `main` or `develop`.
2. Branch off `develop`, do the work, then open a Pull Request **into
   `develop`**.
3. A phase only merges once it is tested and working.
4. `develop` merges into `main` only at a release point.

## Commit messages

Short and descriptive. Conventional-commit prefixes are used for
readability but are not enforced:

```text
feat: add event search endpoint
fix: prevent duplicate ticket on webhook retry
chore: initialize repository
docs: explain branch model
```

## Development method

Eventra is built in many small phases. Each phase does **one** job:

1. Inspect what already exists.
2. Explain the objective.
3. Implement only that phase.
4. Test it.
5. Fix errors.
6. Explain what changed.
7. Stop — never roll into the next phase.

The AI never implements a future phase early. If a phase needs
something that does not exist yet, it is reported as a **dependency**
instead of being silently built.
