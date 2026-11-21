import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import { loadEnv } from 'vite'
import { resolveServerSettings } from './src/shared/serverSettings'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Two presentation surfaces, each with its own renderer entry and preload:
 *   - game: src/renderer/game.html + src/preload/game.ts (window.arcade, no ERP access)
 *   - ERP:  src/renderer/index.html + src/preload/index.ts (window.erp)
 * The production browser build (vite.web.config.ts) keeps using index.html only.
 */
export default defineConfig(({ mode }) => {
  const defaults = resolveServerSettings(mode, loadEnv(mode, __dirname, ''))
  const define = { __ERP_SERVER_DEFAULTS__: JSON.stringify(defaults), __ERP_WEB__: 'false' }
  return {
  main: {
    define,
    build: { outDir: 'out/main' },
  },
  preload: {
    build: {
      outDir: 'out/preload',
      rolldownOptions: {
        input: {
          index: resolve(__dirname, 'src/preload/index.ts'),
          game: resolve(__dirname, 'src/preload/game.ts'),
        },
      },
    },
  },
  renderer: {
    define,
    root: 'src/renderer',
    resolve: { alias: { '@': resolve(__dirname, 'src/renderer/src'), '@shared': resolve(__dirname, 'src/shared') } },
    plugins: [react(), tailwindcss()],
    build: {
      outDir: 'out/renderer',
      chunkSizeWarningLimit: 2500,
      rolldownOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          game: resolve(__dirname, 'src/renderer/game.html'),
        },
      },
    },
  },
  }
})
