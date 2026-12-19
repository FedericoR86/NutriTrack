import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  // Percorsi relativi: la stessa build funziona sul PC e su GitHub Pages (/NutriTrack/).
  base: './',
  server: { port: 5173 },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
