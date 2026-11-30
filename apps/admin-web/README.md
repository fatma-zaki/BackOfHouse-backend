# Back Of House admin web

The admin back-office (React 19, Vite, TanStack Query). It talks to the backend's admin API, `/api/admin/v1` ([contract](../../contracts/admin/openapi.yaml)).

```bash
npm ci
npm run dev     # http://localhost:5173, proxies /api to http://localhost:3000
npm run build
npm run lint
```

## Sign-in

Staff sign in with email and password, or with Google Workspace. Either way the browser never handles a token: the API sets an httpOnly session cookie (`__Host-boh_admin`) and a readable CSRF cookie (`__Host-boh_csrf`) that [src/lib/api-client.ts](src/lib/api-client.ts) sends back as `X-CSRF-Token` on writes.

- **Email and password:** `/login` posts to `POST /auth/password/login`. A wrong email or password, an account with no password, and a disabled account all answer 401 `INVALID_CREDENTIALS`. 10 attempts a minute per IP.
- **Google:** `/login` opens `GET /auth/oidc/start?return_to=<path>` as a full page. Google sends the browser to `GET /auth/oidc/callback`, which sets the cookies and redirects to `ADMIN_WEB_URL` + `return_to`.

Then [SessionProvider](src/app/providers/SessionProvider.tsx) loads `GET /me` (name, role, permissions, `has_password`). A 401 from any call sends the browser back to `/login`. Sign out is `POST /auth/logout`.

**Passwords.** A staff member sets or changes their password from the account menu (`PUT /me/password`, 12 to 128 characters; the current password is needed once one is set; their other sessions end). The first Super admin can get one from the seed (`SEED_SUPER_ADMIN_PASSWORD`), so a fresh setup can sign in without Google.

Both cookies are `SameSite=Strict` with no `Domain`, so the API must share this app's origin. In development the Vite server proxies `/api` to the backend. In production, serve the API under the same host, for example behind a reverse proxy.

### Local setup

**Email and password only** (no Google needed). In `apps/backend/.env`, then run `npx prisma migrate deploy` and `npm run db:seed` there:

```bash
SEED_SUPER_ADMIN_EMAIL=you@example.com
SEED_SUPER_ADMIN_NAME=Your Name
SEED_SUPER_ADMIN_PASSWORD=at-least-12-characters
```

The seed sets the password only while the account has none, so a password changed in the app is kept.

**Google as well.** Also in `apps/backend/.env`:

```bash
STAFF_GOOGLE_WORKSPACE_DOMAIN=backofhouse.sa   # your Workspace domain
STAFF_OIDC_CLIENT_ID=...                       # Google Cloud OAuth client (Web application)
STAFF_OIDC_CLIENT_SECRET=...
STAFF_OIDC_REDIRECT_URI=http://localhost:5173/api/admin/v1/auth/oidc/callback
ADMIN_WEB_URL=http://localhost:5173
```

With Google set up, `SEED_SUPER_ADMIN_EMAIL` must be on the Workspace domain.

Add the same redirect URI to the OAuth client's "Authorized redirect URIs" in Google Cloud. The redirect URI goes through the Vite proxy, so the cookies land on `localhost:5173`. Without the `STAFF_*` variables, Google sign-in answers 503; email and password sign-in still works.

## Permissions in the UI

`GET /me` returns the role and the permission keys. The layout hides screens and buttons from the role matrix in [roles.ts](src/features/auth/lib/roles.ts) (`useSession().can`), or from the API keys (`useSession().hasPermission('broadcasts.manage')`). This only shapes the UI; the API enforces every permission itself.

## API types

Types come from the contract through `@contracts/*`. Import them from [src/lib/admin-api.ts](src/lib/admin-api.ts). After the contract changes, run `npm run contract:types` in `apps/backend`.
