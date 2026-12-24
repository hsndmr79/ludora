// Ludora amblemi (v2, seffaf arka plan) + istege bagli cevrilebilir slogan (varsayilan kapali; yeni amblemde konumu yeniden ayarlanmali).
// yerine ("LUDORA" yazisinin hemen altindaki lacivert seride) HTML metni olarak bindirilir ve secili dile
// gore aninda degisir. Uzun dillerde metin tek satirda kalacak sekilde once harf araligi, sonra yazi boyutu
// kademeli kuculur (alt sinir 9px). Kapsayici ya da dil degisince olcum yeniden yapilir.
import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import '@fontsource/cinzel/700.css';

/** Harfleri birbirine bagli ya da harf araligi kullanmayan yazilar: harf araligi verilmez. */
const NO_TRACKING = new Set(['ar', 'fa', 'ur', 'hi', 'bn', 'th', 'ja', 'zh', 'ko']);
const MIN_PX = 9;
const MAX_TRACK = 0.18; // em
const MIN_TRACK = 0.04; // em

/** tagline: slogan gosterilsin mi (varsayilan kapali; sadece amblem). */
export function BrandLogo({ width = 260, className = '', tagline = false }: { width?: number | string; className?: string; tagline?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.split('-')[0];
  const text = t('brand.tagline');
  const boxRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const tag = tagRef.current;
    if (!tagline || !box || !tag) return;
    const tracking = !NO_TRACKING.has(lang);
    const fit = () => {
      const w = box.clientWidth;
      if (!w) return;
      // Ilk boyut: amblem genisligiyle orantili (eski sloganin boyutu), en fazla 24px
      let size = Math.min(24, Math.max(MIN_PX, w * 0.042));
      let track = tracking ? MAX_TRACK : 0;
      tag.style.fontSize = `${size}px`;
      tag.style.letterSpacing = `${track}em`;
      // 1) once harf araligini daralt
      while (tracking && tag.scrollWidth > tag.clientWidth + 0.5 && track > MIN_TRACK) {
        track = Math.max(MIN_TRACK, track - 0.02);
        tag.style.letterSpacing = `${track}em`;
      }
      // 2) sonra yazi boyutunu orantili kucult (birkac adimda yakinsar)
      for (let i = 0; i < 6 && tag.scrollWidth > tag.clientWidth + 0.5 && size > MIN_PX; i++) {
        size = Math.max(MIN_PX, Math.floor(size * (tag.clientWidth / tag.scrollWidth) * 10) / 10 - 0.2);
        tag.style.fontSize = `${size}px`;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    // Web yazi tipi yuklenince olculer degisir
    document.fonts?.ready.then(fit).catch(() => {});
    return () => ro.disconnect();
  }, [text, lang, tagline]);

  return (
    <div ref={boxRef} className={`brandlogo ${className}`} style={{ width }}>
      <picture>
        <source srcSet="/ludora-logo-640.webp" type="image/webp" />
        <img className="brandlogo__img" src="/ludora-logo.png" alt="Ludora" width={932} height={931} decoding="async" />
      </picture>
      {tagline && (
      <div className="brandlogo__tagwrap">
        <span ref={tagRef} className={`brandlogo__tag ${NO_TRACKING.has(lang) ? 'is-plain' : ''}`} lang={lang} dir={i18n.dir(lang)}>
          {text}
        </span>
      </div>
      )}
    </div>
  );
}
