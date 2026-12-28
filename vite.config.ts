import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `vite build --mode vitrina` genera un solo HTML con datos de ejemplo.
export default defineConfig(({ mode }) =>
  mode === 'vitrina'
    ? { plugins: [react(), viteSingleFile()], build: { outDir: 'vitrina' }, publicDir: false }
    : {
        plugins: [
          react(),
          VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['apple-touch-icon.png'],
            // Solo se guarda la interfaz; los datos financieros nunca pasan por la caché.
            workbox: { globPatterns: ['**/*.{js,css,html,woff2,png}'] },
            manifest: {
              name: 'Mr. Darcy Capital',
              short_name: 'Mr. Darcy',
              description: 'Finanzas del hogar',
              lang: 'es-CO',
              start_url: '/',
              display: 'standalone',
              background_color: '#ffc83d',
              theme_color: '#ffc83d',
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
          }),
        ],
      },
)
