import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1' },
  build: {
    outDir: 'dist/ui',
    target: 'es2023',
    assetsInlineLimit: 0,
    rolldownOptions: {
      onLog(level, log, handler) {
        // Lucide inclut "use client" pour les environnements React Server Components.
        // Cette interface s’exécute intégralement dans Chromium.
        if (
          log.code === 'MODULE_LEVEL_DIRECTIVE' &&
          log.message.includes('use client') &&
          log.message.includes('lucide-react')
        )
          return
        handler(level, log)
      },
    },
  },
})
