# Back Of House

One repository for the Back Of House backend, admin web app and mobile app. Each app keeps its own tooling, lockfile and CI; the API contracts are shared.

| Path | What | Start locally | CI |
| --- | --- | --- | --- |
| [`apps/backend/`](apps/backend/) | API and worker (NestJS, Prisma, Supabase). [README](apps/backend/README.md), [docs](apps/backend/docs/) | `cd apps/backend && npm ci && npm run start:dev` | `ci.yml` |
| [`apps/admin-web/`](apps/admin-web/) | Admin back-office (React, Vite) | `cd apps/admin-web && npm ci && npm run dev` | `admin-web.yml` |
| [`apps/mobile/`](apps/mobile/) | Member app (Flutter) | `cd apps/mobile && flutter pub get && flutter run --dart-define=API_BASE_URL=http://localhost:3000/api/app/v1` | `mobile.yml` |
| [`contracts/`](contracts/) | API contracts: [`app/openapi.yaml`](contracts/app/openapi.yaml) (mobile) and [`admin/openapi.yaml`](contracts/admin/openapi.yaml) (admin web), the source of truth for both surfaces | checked from `apps/backend`: `npm run contracts` | `ci.yml`, `contract-breaking-changes.yml` |

## Working across apps

- **Contract first.** Change `contracts/<surface>/openapi.yaml`, then the backend, then the client, in the same PR.
- **Admin web types** come from the contract: after changing `contracts/admin/openapi.yaml`, run `npm run contract:types` in `apps/backend`. The web app imports them through `@contracts/*` ([apps/admin-web/src/lib/admin-api.ts](apps/admin-web/src/lib/admin-api.ts)), so a breaking change fails the web build in the same PR.
- **CI runs per app.** Each workflow runs only when its app or its contract changes. `secret-scan.yml` and `codeql.yml` run on every change.
- The admin web app and the mobile app were imported from `BackOfHouse-web-z` and `BackOfHouse-App` with their history.
