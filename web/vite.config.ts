import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync } from 'node:zlib';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

import { aliases } from './aliases.ts';

const api = process.env.API_URL ?? 'http://localhost:3000';

/** A smaller copy of each script and style beside it, which the server sends when the browser accepts it. */
const compressed = (): Plugin => ({
  name: 'two-cents-compressed',
  apply: 'build',
  closeBundle() {
    const folder = new URL('dist/assets/', import.meta.url);
    for (const file of readdirSync(folder)) if (/\.(js|css)$/.test(file)) writeFileSync(new URL(`${file}.br`, folder), brotliCompressSync(readFileSync(new URL(file, folder))));
  },
});

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    compressed(),
    // Our own worker; the plugin only gives it the list of the app's files (research R9).
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectRegister: false,
      // Icons: the phone app's `icon.png`, resized. Its drawing fits in the circle Android may cut, so
      // one picture serves both purposes.
      manifest: {
        id: '/',
        name: 'Two Cents',
        short_name: 'Two Cents',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#F7F7FC',
        background_color: '#F7F7FC',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      includeManifestIcons: false,
      injectManifest: { globPatterns: ['**/*.{js,css,html,woff2,png,svg}'] },
    }),
  ],
  resolve: { alias: aliases },
  // One origin for the app and the API, as in production (research R14).
  server: { port: 5173, strictPort: true, proxy: { '/v1': api } },
  preview: { port: 4173, strictPort: true, proxy: { '/v1': api } },
});
