import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    svelte(),
    // Funzionamento senza internet: alla prima apertura il telefono salva tutti i file dell'app.
    VitePWA({
      // l'aggiornamento non parte da solo: l'app mostra "Nuova versione disponibile" e l'utente sceglie
      registerType: 'prompt',
      injectRegister: false,
      // il manifest c'è già in public/manifest.webmanifest
      manifest: false,
      workbox: {
        // app, archivio alimenti, icone, lettore codici a barre (wasm) e libreria PDF
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest,wasm}'],
        // il lettore dei codici a barre pesa circa 1 MB
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  // Percorsi relativi: la stessa build funziona sul PC e su GitHub Pages (/NutriTrack/).
  base: './',
  server: { port: 5173 },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
