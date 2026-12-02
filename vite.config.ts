import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // Kart gorselleri ana dosyaya gomulmesin: ayri dosya olarak onbellege alinsin.
    assetsInlineLimit: (file) => (file.replace(/\\/g, '/').includes('/assets/cards/') ? false : undefined),
  },
});
