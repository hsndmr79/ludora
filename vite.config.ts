import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

declare const process: { env: Record<string, string | undefined> };

export default defineConfig({
  plugins: [react()],
  // Hata bildirimlerinde hangi surumun calistigi gorulsun (Vercel'de commit kisaltmasi)
  define: { __APP_VERSION__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA ?? 'local').slice(0, 7) + '-' + new Date().toISOString().slice(0, 16)) },
  build: {
    // Kart gorselleri ana dosyaya gomulmesin: ayri dosya olarak onbellege alinsin.
    assetsInlineLimit: (file) => (file.replace(/\\/g, '/').includes('/assets/cards/') ? false : undefined),
  },
});
