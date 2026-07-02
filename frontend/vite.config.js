import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The dev server proxies any request starting with /api to the FastAPI
// backend on port 8000. This means the frontend can simply call
// fetch('/api/buffer') with no CORS issues and no hardcoded backend URL.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // `@` -> src, so imports like `@/lib/tod-api` and `@/components/tod/App` work.
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
