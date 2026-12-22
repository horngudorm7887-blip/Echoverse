import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'
import { localInbox } from './local-inbox'
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const base = env.VITE_BASE_PATH || '/'
  if (!/^\/(?:[\w.-]+\/)*$/.test(base)) throw Error('Use / or /repository/ as the base path')
  return {
    base,
    server: { watch: { ignored: ['**/.artifacts/**', '**/test-results/**', '**/.wrangler/**'] } },
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    plugins: [
      react(),
      localInbox(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        manifest: {
          name: 'Echoverse',
          short_name: 'Echoverse',
          description: 'Your personal music library',
          theme_color: '#101011',
          background_color: '#101011',
          display: 'standalone',
          start_url: base,
          scope: base,
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
          navigateFallback: base + 'index.html',
          cleanupOutdatedCaches: true,
          ...(process.env.ECHOVERSE_REPLACE_DEMO_BUILD === '1'
            ? { skipWaiting: true, clientsClaim: true }
            : {}),
        },
      }),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks: { react: ['react', 'react-dom', 'react-router-dom'], motion: ['motion/react'] },
        },
      },
    },
  }
})
