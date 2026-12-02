// Oyun kurallarini Supabase Edge Function (Deno) icin tek dosyaya paketler.
// Kullanim: npm run build:server  ->  supabase/functions/_shared/games.js
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: 'src/server/index.ts',
      formats: ['es'],
      fileName: () => 'games.js',
    },
    outDir: 'supabase/functions/_shared',
    emptyOutDir: false,
    minify: false,
    target: 'es2022',
    copyPublicDir: false,
  },
});
