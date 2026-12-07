/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/overload/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        // 11 MB of exercise drawings: fetch on first view and keep, rather than download all at install
        globIgnores: ['guides/**'],
        runtimeCaching: [{ urlPattern: /\/guides\/[^/]+\.svg$/, handler: 'CacheFirst', options: { cacheName: 'guides', expiration: { maxEntries: 600 } } }],
      },
      manifest: {
        name: 'Overload',
        short_name: 'Overload',
        description: 'Personal gym tracker: XP, predictions and rankings.',
        display: 'standalone',
        start_url: '/overload/',
        scope: '/overload/',
        background_color: '#09090A',
        theme_color: '#09090A',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'jsdom', setupFiles: ['src/test-setup.ts'] },
})
