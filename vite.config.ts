/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { networkInterfaces } from 'node:os'
import { VitePWA } from 'vite-plugin-pwa'
import type { OutputChunk } from 'rollup'
import pkg from './package.json' with { type: 'json' }

/**
 * Collects the JS chunks the consumer PWA (and the landing page shell) can need offline,
 * by walking Rollup's chunk graph. Only these are precached; the wallet stack, charts,
 * map and 3D chunks are cached on first use instead of being downloaded by every shopper.
 */
const offlineChunks = new Set<string>()
const OFFLINE_ROOTS = /src[\\/](features[\\/]consumer|services[\\/]api[\\/]demo|App\.tsx)/
// 3D chunks and the judge guide: fetched only when actually used, never by the consumer service worker
// and the landing page's live partner evidence, which consumers never need offline
const NEVER_PRECACHE = /(three|HeroScene|MooScene|GuideOverlay|JudgeDemoPage|moo|TrustEvidence)-/i

function offlineChunkGraph(): Plugin {
  return {
    name: 'mc-offline-chunk-graph',
    apply: 'build',
    generateBundle(_, bundle) {
      offlineChunks.clear()
      const chunks = Object.values(bundle).filter((c): c is OutputChunk => c.type === 'chunk')
      const byFile = new Map(chunks.map((c) => [c.fileName, c]))
      // static imports are always followed; dynamic imports only from the root chunks themselves
      // (the entry chunk holds the router's lazy imports for every screen, so it must not leak through)
      const visit = (file: string) => {
        if (offlineChunks.has(file) || NEVER_PRECACHE.test(file)) return
        const c = byFile.get(file)
        if (!c) return
        offlineChunks.add(file)
        c.imports.forEach(visit)
      }
      for (const c of chunks) {
        if (c.isEntry) visit(c.fileName)
        if (c.moduleIds.some((id) => OFFLINE_ROOTS.test(id))) {
          visit(c.fileName)
          c.dynamicImports.forEach(visit)
        }
      }
    },
  }
}
/**
 * The computer's address on the local network, so a QR shown on screen can be opened by a
 * phone on the same Wi-Fi. Virtual adapters (WSL, Hyper-V, VirtualBox, VMware, Docker) are skipped.
 */
function lanAddress(): string | null {
  const virtual = /(vethernet|wsl|hyper-v|virtualbox|vmware|docker|vbox|loopback|tailscale|zerotier)/i
  const candidates = Object.entries(networkInterfaces())
    .filter(([name]) => !virtual.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address)
  // prefer common home and office ranges
  return candidates.find((a) => a.startsWith('192.168.')) ?? candidates.find((a) => a.startsWith('10.')) ?? candidates[0] ?? null
}

// `--mode phone` (npm run dev:phone / preview:phone): serve on the LAN over HTTPS, because phone
// browsers only allow the camera on secure origins. The certificate is self-signed, so the phone
// shows a warning once.
export default defineConfig(({ mode }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __MC_LAN_HOST__: JSON.stringify(mode === 'phone' ? lanAddress() : null),
  },
  server: mode === 'phone' ? { host: true } : undefined,
  preview: mode === 'phone' ? { host: true } : undefined,
  plugins: [
    react(),
    ...(mode === 'phone' ? [basicSsl()] : []),
    offlineChunkGraph(),
    VitePWA({
      // "autoUpdate": a new deploy activates on its own and the page reloads, so nobody keeps an old
      // build. Complaint drafts live in IndexedDB and tour progress in localStorage, so nothing is lost.
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon-32.png', 'favicon-48.png', 'apple-touch-icon.png', 'brand/milkchain-logo-128.png'],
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
        // with autoUpdate: a new worker activates at once and takes control of open pages
        skipWaiting: true,
        clientsClaim: true,
        // app shell: every route is served from the precached index.html when offline
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // full-resolution logo is a source asset; the UI uses the 128px version
        // judge-guide styles load with the guide, never via the consumer precache
        globIgnores: ['**/og-image.png', '**/brand/milkchain-logo.png', '**/GuideOverlay-*.css', '**/JudgeDemoPage-*.css', '**/MooScene-*', '**/PackagesPage-*.css'],
        // precache only the JS the consumer PWA can need offline (see offlineChunkGraph)
        manifestTransforms: [
          async (entries) => ({
            manifest: entries.filter((e) => !e.url.endsWith('.js') || offlineChunks.has(e.url.replace(/^\//, ''))),
            warnings: [],
          }),
        ],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          {
            // hashed build assets are immutable: cache every other chunk the first time it loads
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: { cacheName: 'assets', expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 60 } },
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
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
}))
