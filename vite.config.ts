import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

declare const process: { env: Record<string, string | undefined> };

/** Uygulama dosyasini ve bagli parcalarini index.html'de onceden ister: giris dosyasi inmeden indirme baslar. */
const preloadApp = (): Plugin => ({
  name: 'ludora-preload-app',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(_html, { bundle }) {
      const chunks = Object.values(bundle ?? {}).filter((c) => c.type === 'chunk');
      const boot = chunks.find((c) => c.facadeModuleId?.endsWith('/src/boot.tsx'));
      const files = new Set<string>();
      const css = new Set<string>();
      const walk = (f: string) => {
        if (files.has(f)) return;
        files.add(f);
        const c = chunks.find((x) => x.fileName === f);
        c?.viteMetadata?.importedCss.forEach((x) => css.add(x));
        c?.imports.forEach(walk);
      };
      if (boot) walk(boot.fileName);
      // Oyuncunun dil dosyasi da bastan istenir (secim i18n.ts'teki detectLang ile ayni; tutmazsa sadece bir istek bosa gider)
      const langs = Object.fromEntries(
        chunks.flatMap((c) => {
          const code = /\/locales\/(\w+)\.json$/.exec(c.facadeModuleId ?? '')?.[1];
          return code ? [[code, `/${c.fileName}`]] : [];
        }),
      );
      const pick = `(function(m){try{var l=localStorage.getItem('ludora.lang'),a=(l?[l]:[]).concat(navigator.languages||[]),i,u;for(i=0;i<a.length&&!u;i++)u=m[a[i].toLowerCase().split('-')[0].replace(/^tl$/,'fil')];l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href=u||m.en;document.head.appendChild(l)}catch(e){}})(${JSON.stringify(langs)})`;
      const head = 'head' as const;
      return [
        { tag: 'script', children: pick, injectTo: 'head-prepend' as const },
        ...[...css].map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'style', crossorigin: true, href: `/${f}` }, injectTo: head })),
        ...[...files].map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${f}` }, injectTo: head })),
      ];
    },
  },
});

export default defineConfig({
  plugins: [react(), preloadApp()],
  // Hata bildirimlerinde hangi surumun calistigi gorulsun (Vercel'de commit kisaltmasi)
  define: { __APP_VERSION__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA ?? 'local').slice(0, 7) + '-' + new Date().toISOString().slice(0, 16)) },
  build: {
    rolldownOptions: {
      output: {
        // Az degisen kutuphaneler ayri: yeni surum cikinca oyuncu bunlari yeniden indirmez
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
          ],
        },
      },
    },
    // Kart gorselleri ana dosyaya gomulmesin: ayri dosya olarak onbellege alinsin.
    assetsInlineLimit: (file) => (file.replace(/\\/g, '/').includes('/assets/cards/') ? false : undefined),
  },
});
