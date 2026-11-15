# Arbeitslos

A calm, responsive job-discovery experience for people looking for work in Germany. The app searches a public job feed and lets people use Google sign-in to keep saved roles and application tracking private to their account.

## Run locally

Requirements: Node.js 20.9 or newer.

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Available commands

- `npm run dev` — start the local development server
- `npm run lint` — run ESLint
- `npm run typecheck` — check TypeScript types
- `npm run build` — create the production build
- `npm start` — serve the production build

## Project structure

```text
src/
  app/
    auth/callback/route.ts  Google OAuth callback and session exchange
    api/jobs/route.ts    Cached job-feed proxy, normalization and filtering
    globals.css          Responsive visual system
    layout.tsx           App metadata and document layout
    page.tsx             Main page
  components/
    job-explorer.tsx     Search, account, saved jobs, tracker and details UI
  lib/
    account-data.ts      Per-user data loading and legacy browser-data import
    jobs.ts              Feed schema, field validation and normalization
    supabase/
      client.ts          Browser Supabase client
supabase/
  migrations/            Per-user tables and row-level security policies
scripts/
  prepare-job-feed.py    Validates and compresses scraper output for publishing
.github/
  workflows/             12-hour scraper and feed publishing schedule
```

## Job data

The scheduled scraper runs every 12 hours and publishes a compressed `jobs.json.gz` snapshot to a public Supabase Storage bucket. Before scraping, it restores the last published snapshot; jobs not seen for seven days are pruned, and the next successful upload replaces the entire snapshot so those jobs disappear from the feed. This is a shared storage snapshot, not one database row per job. The API decompresses and normalizes it into a per-process memory cache for six hours; concurrent refreshes share one download. If a refresh fails after a valid load, the last good dataset is served with a stale indicator and the server retries after one minute. Until the Supabase snapshot is available, the API falls back to the existing public feed.

To enable scheduled updates:

1. Run [`supabase/migrations/20261115000000_create_job_feed_bucket.sql`](./supabase/migrations/20261115000000_create_job_feed_bucket.sql) in the Supabase SQL Editor.
2. In the repository's **Settings → Secrets and variables → Actions**, add `SUPABASE_URL` (the project URL) and `SUPABASE_SERVICE_ROLE_KEY` (the service-role secret from Supabase). The service-role key is only used by the publishing workflow; never add it to `.env.local` or a `NEXT_PUBLIC_*` variable.
3. After the migration and secrets are set, run **Refresh job feed** from the repository's Actions tab once to publish the first snapshot. The schedule runs at 00:00 and 12:00 UTC; GitHub may delay scheduled starts.

The workflow runs the scraper from a pinned upstream revision, keeps TLS certificate verification enabled, and validates that at least one usable listing was observed during that run before publishing. Failed or empty scrapes do not replace the current snapshot.

The inspected feed provides an ID, company, title, location, original URL, posting date, category, language, visa status and source. It does not consistently provide salary, full descriptions, or reliable remote/workplace metadata, so those are not invented or presented as confirmed facts. Employment type is inferred only when the title or category explicitly indicates a known type. Language and sponsorship values that are absent or unknown remain unspecified.

The API endpoint `/api/jobs` supports keyword, city/state, category, employment type, language and visa filters, with 12 results per page. Search filters are reflected in the page URL and can be bookmarked.

## Google sign-in and account storage

Create a Supabase project, then configure the app:

1. Copy `.env.example` to `.env.local` (`Copy-Item .env.example .env.local` in PowerShell) and add the project URL and **publishable** key from your Supabase project settings:

   ```text
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```

2. In the Supabase SQL Editor, run [`supabase/migrations/20261114230000_add_user_job_data.sql`](./supabase/migrations/20261114230000_add_user_job_data.sql). It creates the saved-job and application tables and enables row-level security so each signed-in user can access only their own rows. Run the separate job-feed bucket migration above to enable scraper publishing.
3. In Google Cloud Console, create an OAuth client and add the Supabase-provided callback URL (shown in the Google provider settings) to its authorized redirect URIs. In Supabase Authentication → Providers, enable Google and enter the Google client ID and secret.
4. Add `http://localhost:3000/auth/callback` to Supabase’s allowed redirect URLs. Set your production site URL and add its `/auth/callback` URL before deploying.
5. Restart the development server after editing `.env.local`.

The app uses Supabase Auth for Google accounts and stores saved jobs, application status, timestamps, and private notes in Postgres. Existing saved jobs and tracker entries in this browser are imported once after sign-in; existing cloud rows are kept if an imported row has the same job ID. Theme preference remains local to the browser. Deleting a Supabase Auth user cascades to that user’s saved jobs and applications.

Only the Supabase URL and publishable key belong in `.env.local`; **never put a Supabase service-role key in a `NEXT_PUBLIC_*` variable or browser code**. If the environment variables or Google provider are not configured, public job browsing still works but account features remain unavailable.

The application tracker is a personal reminder; opening an external job page does not mark a role as applied.

The in-memory job-feed cache is per server process and is lost on restart; a cold server instance downloads the compressed snapshot once. The shared Supabase Storage snapshot lets separate server instances use the same published feed.

## Environment

Public browsing uses the Supabase Storage snapshot when configured and falls back to the existing public feed if it is unavailable. Supabase account features require the two public environment variables above. `.env.example` is a template; keep real values in the ignored `.env.local` file. Keep the service-role key only in GitHub Actions secrets.
