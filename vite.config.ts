/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      // "prompt" lets the app show an "update available" notice instead of silently swapping code
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/consumer/home',
        name: 'Milk Chain — Know Your Milk',
        short_name: 'Milk Chain',
        description: 'Scan a dairy package to see its recorded journey, check its identity and report suspicious products.',
        start_url: '/consumer/home',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#EDECE6',
        theme_color: '#1546D9',
        lang: 'en-IN',
        categories: ['food', 'utilities'],
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [{ name: 'Scan a product', short_name: 'Scan', url: '/consumer/scan', icons: [{ src: '/pwa-192.png', sizes: '192x192' }] }],
      },
      workbox: {
        // app shell: every route is served from the precached index.html when offline
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // the 3D and wallet chunks are large; cache them on first use instead of precaching
        globIgnores: ['**/three-*.js', '**/wallet-*.js', '**/og-image.png'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/assets\/(three|wallet)-.*\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'lazy-chunks', expiration: { maxEntries: 10 } },
          },
          {
            urlPattern: ({ url }) => /tile\.openstreetmap\.org$/.test(url.hostname),
            handler: 'CacheFirst',
            options: { cacheName: 'map-tiles', expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 7 } },
          },
          // API responses are intentionally NOT cached by the service worker:
          // verification results must be fresh, and stale results are shown only with an explicit label.
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    // the three.js chunk (~250 kB gzip) is only fetched lazily by the hero scene on WebGL devices
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (/[\\/](three|@react-three)[\\/]/.test(id)) return 'three'
          if (/[\\/](framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return 'motion'
          if (/[\\/](leaflet|react-leaflet|@react-leaflet)[\\/]/.test(id)) return 'map'
          if (/[\\/](recharts|d3-[^\\/]+|victory-vendor)[\\/]/.test(id)) return 'charts'
          // wallet stack: only loaded inside /app, never by the consumer PWA
          if (/[\\/](@rainbow-me|wagmi|@wagmi|@walletconnect|@reown|@coinbase|@metamask|@safe-global|@base-org)[\\/]/.test(id)) return 'wallet'
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
