import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Production browser build served by the backend:
 *   /app, /app/{companySlug}   → index.html (Laravel WebAppController)
 *   /app-assets/*              → these compiled assets (static files)
 *
 * No backend address is embedded: browsers always call their own HTTPS origin.
 * Electron's build (electron.vite.config.ts) is unaffected.
 *
 *   npm run build:web                      → ../backend/public/app-assets
 *   ERP_WEB_OUT_DIR=/path npm run build:web → custom output folder
 */
export default defineConfig(() => ({
  define: { __ERP_SERVER_DEFAULTS__: JSON.stringify({ serverUrl: '', licenseServerUrl: '' }), __ERP_WEB__: 'true' },
  root: 'src/renderer',
  base: '/app-assets/',
  resolve: { alias: { '@': resolve(__dirname, 'src/renderer/src'), '@shared': resolve(__dirname, 'src/shared') } },
  plugins: [react(), tailwindcss(), {
    // The page is served by Laravel with its own CSP header; drop the desktop meta CSP that allows http: origins.
    name: 'manzoma-web-csp',
    // The browser ERP keeps its own name; the desktop HTML title is the arcade name.
    transformIndexHtml: (html: string) => html.replace(/\s*<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?\/>/, '').replace(/<title>[^<]*<\/title>/, '<title>ManzomaERP</title>'),
  }],
  build: { outDir: process.env.ERP_WEB_OUT_DIR ? resolve(process.env.ERP_WEB_OUT_DIR) : resolve(__dirname, '../backend/public/app-assets'), emptyOutDir: true, chunkSizeWarningLimit: 2500 },
}))
