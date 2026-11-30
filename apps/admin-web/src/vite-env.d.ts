/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Admin API base. Defaults to `/api/admin/v1` (same origin, proxied in development). */
  readonly VITE_ADMIN_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
