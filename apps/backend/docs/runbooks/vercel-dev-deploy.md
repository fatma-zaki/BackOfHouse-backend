# Shared development deployment on Vercel

Temporary, for development only. One Vercel project serves the admin web app at `/`, both API surfaces at `/api/*` and Swagger at `/docs/app` and `/docs/admin`. It uses the same Supabase project as local development. Production keeps the api and worker containers (ADR-022).

## Deploy

Live at https://back-of-house-dev.vercel.app (project `back-of-house-dev`). Run the mobile app against it with `flutter run --dart-define-from-file=config/dev-cloud.json`.

From the repository root: `npx vercel deploy --prod`. The build is defined in `vercel.json`; the function is `api/index.js`, which loads `apps/backend/src/vercel.ts`.

Apply migrations first, from `apps/backend`: `npm run db:migrate:deploy`. The deployment never runs them.

## Environment variables (Vercel project, Production)

| Variable | Value |
| --- | --- |
| `APP_ENV` | `local`: development senders for SMS, email and push |
| `DATABASE_URL` | the transaction pooler URL, port 6543 |
| `DATABASE_POOL_SIZE` | `3` |
| `JOBS_ENABLED` | `false` |
| `NODEJS_HELPERS` | `0`: Nest parses request bodies itself |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | as in the local `.env` |
| `STORAGE_BUCKET_*` | as in the local `.env` |

Do not set `NODE_ENV`; Vercel sets it to `production` at runtime.

## Differences from production

- **Admin web and API share one origin.** The staff cookies are `__Host-` and `SameSite=Strict`, so the admin web app cannot sign in from another domain.
- **Background work follows traffic.** After each response the function drains the outbox and, at most once a minute, runs the jobs that repeat within the hour. With no traffic nothing runs. Hourly and daily clean-ups run only in the real worker.
- **Request bodies stop at about 4.5 MB**, Vercel's limit, although the API accepts documents up to 10 MB.
- **Phone sign-in codes are in the function logs** (`npx vercel logs`). No SMS, email or push is really sent.
- **Rate limits are per instance**, in memory.

## Remove it

Delete the Vercel project, then `api/`, `vercel.json`, `.vercelignore`, `src/vercel.ts`, `request-driven-worker.ts` and `JobsService.runFrequentOnce`.
