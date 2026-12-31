# COGAAN Events

COGAAN Events is the official multi-event record, scoring, and leaderboard platform for **COGAAN** — the **Coding, Gaming, and Animation Club** at **GITAM University, Hyderabad**. Organizers can publish event posters and descriptions for gaming and technical game events, manage participants and games, collect volunteer-entered scores, review corrections, and share event-specific leaderboards.

## Features

- **Event directory and administration:** View public event cards and manage event details, dates, venues, posters, and publication settings from the site admin portal.
- **Event-specific pages:** Each event has its own leaderboard, volunteer scoring station, and admin dashboard.
- **Participant and game management:** Register participants individually or import them from Excel, create games, and configure non-overlapping score-to-points rules.
- **Volunteer scoring:** Volunteers use an event PIN and can enter awarded points directly or submit a raw score for automatic scoring. Submissions are associated with the volunteer and protected against duplicate retries.
- **Corrections and audit history:** Volunteers can request score corrections; event admins review and approve or reject requests. Score submissions, corrections, and volunteer activity are auditable.
- **Leaderboards and Excel exports:** Publish or hide results and download event-scoped reports for standings, participant rosters, player points, score history, and volunteer activity.
- **Retro arcade interface:** Responsive Next.js UI with COGAAN branding and event posters.

## Tech stack

- Next.js 14 App Router, React 18, and TypeScript
- Tailwind CSS
- Supabase PostgreSQL and Storage; database access is performed by server routes
- ExcelJS for XLSX reports
- Zod for input validation

## Requirements

- Node.js 18 or newer
- A Supabase project

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a local environment file from the template:

   ```bash
   cp .env.example .env.local
   ```

   On Windows PowerShell, use `Copy-Item .env.example .env.local`.

3. Configure the Supabase URL and server-only secret key, then create the site admin PIN hash:

   ```bash
   node scripts/hash-pin.mjs <six-digit-admin-pin>
   ```

   Put the resulting `scrypt$...` value in `ADMIN_PIN_HASH`. Set a random `SESSION_SECRET` of at least 16 characters and choose a separate `FLUSH_PASSWORD`. Never expose the Supabase secret key or these values in client-side code or commit them to the repository.

4. Start the development server:

   ```bash
   npm run dev
   ```

   Visit [http://localhost:3000](http://localhost:3000).

## Application routes

| Route | Purpose |
| --- | --- |
| `/` | Public directory of events |
| `/admin` | Site admin: create and edit events |
| `/events/[slug]/leaderboard` | Public leaderboard for an event |
| `/events/[slug]/volunteer` | Volunteer scoring station |
| `/events/[slug]/admin` | Event dashboard |
| `/events/[slug]/admin/players` | Manage event participants |
| `/events/[slug]/admin/games` | Manage games and scoring rules |
| `/events/[slug]/admin/correction-requests` | Review score correction requests |
| `/events/[slug]/admin/volunteer-activity` | Review volunteer and correction activity |
| `/events/[slug]/admin/exports` | Download event reports |

## Supabase setup

1. Create a Supabase project.
2. In the SQL Editor, run [`supabase/migrations/20261229000000_init_cogaan_events.sql`](supabase/migrations/20261229000000_init_cogaan_events.sql).
3. Create a **public** Storage bucket named `event-posters` for event poster images. Poster uploads are handled by the server using the secret key.
4. Add the environment variables from `.env.example` to `.env.local` for local use and to your hosting provider for deployment.
5. Start the application and create events through `/admin`. Set volunteer PINs in the event settings.

The migration creates the event, participant, game, scoring, and audit tables. No seed data is included; events and their information are added through the admin portal.

## Tests and production

Run the automated logic tests:

```bash
npm run test
```

Create and run a production build:

```bash
npm run build
npm run start
```

## Deployment

Deploy the repository to a Node.js hosting provider such as Vercel. Configure `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `ADMIN_PIN_HASH`, `SESSION_SECRET`, and `FLUSH_PASSWORD` as server-side environment variables before deploying. Apply the Supabase migration and create the `event-posters` Storage bucket first.
