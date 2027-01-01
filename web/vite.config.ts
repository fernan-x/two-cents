import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

import { aliases } from './aliases.ts';

const api = process.env.API_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Our own worker; the plugin only gives it the list of the app's files (research R9).
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectRegister: false,
      manifest: false,
      injectManifest: { globPatterns: ['**/*.{js,css,html,woff2,png,svg}'] },
    }),
  ],
  resolve: { alias: aliases },
  // One origin for the app and the API, as in production (research R14).
  server: { port: 5173, strictPort: true, proxy: { '/v1': api } },
  preview: { port: 4173, strictPort: true, proxy: { '/v1': api } },
});
