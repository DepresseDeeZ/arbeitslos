# Arbeitslos

A calm, responsive job-discovery experience for people looking for work in Germany. The app searches a public job feed, displays only the listing fields available from that feed, and keeps saved roles and application notes in the visitor’s browser.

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
    api/jobs/route.ts    Cached job-feed proxy, normalization and filtering
    globals.css          Responsive visual system
    layout.tsx           App metadata and document layout
    page.tsx             Main page
  components/
    job-explorer.tsx     Search, saved jobs, tracker and details UI
  lib/
    jobs.ts              Feed schema, field validation and normalization
```

## Job data

The server reads the public `jobs.json` feed from the `work-in-germany` repository. The feed is currently about 41 MB, so the API normalizes it into a per-process memory cache for six hours rather than relying on Next.js's smaller data-cache limit. Concurrent refreshes share one fetch. If an update fails after a valid load, the last good dataset is served with a stale indicator and the server retries after one minute.

The inspected feed provides an ID, company, title, location, original URL, posting date, category, language, visa status and source. It does not consistently provide salary, full descriptions, or reliable remote/workplace metadata, so those are not invented or presented as confirmed facts. Employment type is inferred only when the title or category explicitly indicates a known type. Language and sponsorship values that are absent or unknown remain unspecified.

The API endpoint `/api/jobs` supports keyword, city/state, category, employment type, language and visa filters, with 12 results per page. Search filters are reflected in the page URL and can be bookmarked.

## Local-first features and limitations

Saved jobs, application status, and theme preference are stored in browser `localStorage`. They are private to that browser and are not synchronized between devices. The application tracker is a personal reminder; opening an external job page does not mark a role as applied.

This project does not include user accounts, a database, email, an admin console, or a persistent ingestion service. The in-memory feed cache is per server process and is lost on restart; a cold server instance must download the feed once. Use shared object storage or a database and scheduled ingestion before scaling to multiple server instances.

## Environment

No secrets are required for local development. `.env.example` is included as a starting point for future server-side configuration.
