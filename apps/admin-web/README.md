# Back Of House admin web

The admin back-office (React 19, Vite, TanStack Query). It talks to the backend's admin API, `/api/admin/v1` ([contract](../../contracts/admin/openapi.yaml)).

```bash
npm ci
npm run dev     # http://localhost:5173, proxies /api to http://localhost:3000
npm run build
npm run lint
```

## Sign-in

Staff sign in with Google Workspace. The browser never handles a token: the API sets an httpOnly session cookie (`__Host-boh_admin`) and a readable CSRF cookie (`__Host-boh_csrf`) that [src/lib/api-client.ts](src/lib/api-client.ts) sends back as `X-CSRF-Token` on writes.

1. `/login` opens `GET /auth/oidc/start?return_to=<path>` as a full page. The API redirects to Google.
2. Google sends the browser to `GET /auth/oidc/callback`. The API sets both cookies and redirects to `ADMIN_WEB_URL` + `return_to`.
3. [SessionProvider](src/app/providers/SessionProvider.tsx) loads `GET /me` (name, role, permissions). A 401 from any call sends the browser back to `/login`.
4. Sign out is `POST /auth/logout`.

Both cookies are `SameSite=Strict` with no `Domain`, so the API must share this app's origin. In development the Vite server proxies `/api` to the backend. In production, serve the API under the same host, for example behind a reverse proxy.

### Local setup

In `apps/backend/.env`:

```bash
STAFF_GOOGLE_WORKSPACE_DOMAIN=backofhouse.sa   # your Workspace domain
STAFF_OIDC_CLIENT_ID=...                       # Google Cloud OAuth client (Web application)
STAFF_OIDC_CLIENT_SECRET=...
STAFF_OIDC_REDIRECT_URI=http://localhost:5173/api/admin/v1/auth/oidc/callback
ADMIN_WEB_URL=http://localhost:5173
SEED_SUPER_ADMIN_EMAIL=you@backofhouse.sa      # then: npm run db:seed
SEED_SUPER_ADMIN_NAME=Your Name
```

Add the same redirect URI to the OAuth client's "Authorized redirect URIs" in Google Cloud. The redirect URI goes through the Vite proxy, so the cookies land on `localhost:5173`. Without the `STAFF_*` variables, sign-in answers 503.

## Permissions in the UI

`GET /me` returns the role and the permission keys. The layout hides screens and buttons from the role matrix in [roles.ts](src/features/auth/lib/roles.ts) (`useSession().can`), or from the API keys (`useSession().hasPermission('broadcasts.manage')`). This only shapes the UI; the API enforces every permission itself.

## API types

Types come from the contract through `@contracts/*`. Import them from [src/lib/admin-api.ts](src/lib/admin-api.ts). After the contract changes, run `npm run contract:types` in `apps/backend`.
