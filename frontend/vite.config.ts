import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    // PWA: app instalable con actualización automática
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'icon.svg'],
      workbox: {
        // Las fuentes también se guardan para usar la app sin conexión. Esta lista
        // reemplaza la de defecto, por eso repite js, css y html
        globPatterns: ['**/*.{js,css,html,woff2}'],
      },
      manifest: {
        name: 'Calculadora ganadera',
        short_name: 'Calc. ganadera',
        description: 'Seguimiento del ciclo ganadero: cría, recría y engorde',
        lang: 'es-AR',
        theme_color: '#a1362f',
        background_color: '#f5f3ec',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // Reenvía /api al backend para evitar el bloqueo por CORS
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
    // En Docker sobre Windows, los cambios se detectan por sondeo (polling)
    watch: {
      usePolling: process.env.WATCH_POLLING === 'true',
    },
  },
})
