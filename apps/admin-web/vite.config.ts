import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      // Same-origin API in development: the session cookies (`__Host-`, SameSite=Strict)
      // are set on this origin, so the Google callback must come through here too
      // (STAFF_OIDC_REDIRECT_URI=http://localhost:5173/api/admin/v1/auth/oidc/callback).
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY_TARGET || 'http://localhost:3000',
          xfwd: true,
        },
      },
    },
  }
})
