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
```

## Job data

The server reads the public `jobs.json` feed from the `work-in-germany` repository. The feed is currently about 41 MB, so the API normalizes it into a per-process memory cache for six hours rather than relying on Next.js's smaller data-cache limit. Concurrent refreshes share one fetch. If an update fails after a valid load, the last good dataset is served with a stale indicator and the server retries after one minute.

The inspected feed provides an ID, company, title, location, original URL, posting date, category, language, visa status and source. It does not consistently provide salary, full descriptions, or reliable remote/workplace metadata, so those are not invented or presented as confirmed facts. Employment type is inferred only when the title or category explicitly indicates a known type. Language and sponsorship values that are absent or unknown remain unspecified.

The API endpoint `/api/jobs` supports keyword, city/state, category, employment type, language and visa filters, with 12 results per page. Search filters are reflected in the page URL and can be bookmarked.

## Google sign-in and account storage

Create a Supabase project, then configure the app:

1. Copy `.env.example` to `.env.local` (`Copy-Item .env.example .env.local` in PowerShell) and add the project URL and **publishable** key from your Supabase project settings:

   ```text
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```

2. In the Supabase SQL Editor, run [`supabase/migrations/20261114230000_add_user_job_data.sql`](./supabase/migrations/20261114230000_add_user_job_data.sql). It creates the saved-job and application tables and enables row-level security so each signed-in user can access only their own rows.
3. In Google Cloud Console, create an OAuth client and add the Supabase-provided callback URL (shown in the Google provider settings) to its authorized redirect URIs. In Supabase Authentication → Providers, enable Google and enter the Google client ID and secret.
4. Add `http://localhost:3000/auth/callback` to Supabase’s allowed redirect URLs. Set your production site URL and add its `/auth/callback` URL before deploying.
5. Restart the development server after editing `.env.local`.

The app uses Supabase Auth for Google accounts and stores saved jobs, application status, timestamps, and private notes in Postgres. Existing saved jobs and tracker entries in this browser are imported once after sign-in; existing cloud rows are kept if an imported row has the same job ID. Theme preference remains local to the browser. Deleting a Supabase Auth user cascades to that user’s saved jobs and applications.

Only the Supabase URL and publishable key belong in `.env.local`; **never put a Supabase service-role key in a `NEXT_PUBLIC_*` variable or browser code**. If the environment variables or Google provider are not configured, public job browsing still works but account features remain unavailable.

The application tracker is a personal reminder; opening an external job page does not mark a role as applied.

The in-memory job-feed cache is per server process and is lost on restart; a cold server instance must download the feed once. Use shared object storage or a database and scheduled ingestion before scaling the job-feed service to multiple server instances.

## Environment

The public job feed needs no credentials. Supabase account features require the two public environment variables above. `.env.example` is a template; keep real values in the ignored `.env.local` file.
