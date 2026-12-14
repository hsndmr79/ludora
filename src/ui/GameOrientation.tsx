import { useEffect } from 'react';
import { isMobileGameDevice } from '../net/gameAccess';

interface GameOrientationProps {
  active: boolean;
  /** Oyun masasi mi? (masaustunde dar pencerede de dondurulur); degilse sadece dokunmatik cihazlarda */
  game?: boolean;
}

export function GameOrientation({ active, game = true }: GameOrientationProps) {
  useEffect(() => {
    const root = document.documentElement;
    const orientation = window.screen.orientation;
    if (!active) {
      root.classList.remove('game-landscape-fallback');
      return;
    }

    let cancelled = false;
    let locked = false;
    let pending = false;
    let retryNeeded = true;
    const syncFallback = () => {
      // Oyun acilir acilmaz yatay: cihaz modeli / isletim sistemine bakilmaz.
      // Dikey ekranda CSS dondurme (yedek yol) uygulanir; cok genis masaustu
      // penceresi (kisa kenar > 1100px ve dokunma yok) haric tutulur, orada
      // dikey duzen zaten sorunsuz calisir.
      const portrait = window.matchMedia('(orientation: portrait)').matches;
      const shortSide = Math.min(window.innerWidth, window.innerHeight);
      const fallback = portrait && (navigator.maxTouchPoints > 0 || (game && shortSide <= 1100));
      const changed = root.classList.contains('game-landscape-fallback') !== fallback;
      root.classList.toggle('game-landscape-fallback', fallback);
      if (changed) window.dispatchEvent(new Event('ludora:gameorientationchange'));
    };
    const requestLock = async () => {
      if (pending || cancelled) return;
      pending = true;
      try {
        if (!orientation || typeof orientation.lock !== 'function') {
          await enterFullscreen();
          retryNeeded = false;
          return;
        }
        // Telefonda tam ekran: adres cubugu gizlenir; Android'de yon kilidi de ancak tam ekranda calisir.
        await enterFullscreen();
        await orientation.lock('landscape');
        if (cancelled) {
          orientation.unlock?.();
          return;
        }
        locked = true;
        retryNeeded = false;
      } catch {
        retryNeeded = true;
      } finally {
        pending = false;
      }
    };
    const retryOnGesture = () => {
      if (retryNeeded) void requestLock();
      else if (!document.fullscreenElement) void enterFullscreen();
    };

    syncFallback();
    window.addEventListener('resize', syncFallback);
    window.addEventListener('orientationchange', syncFallback);
    orientation?.addEventListener('change', syncFallback);
    window.addEventListener('pointerdown', retryOnGesture, { capture: true, passive: true });
    void requestLock();

    return () => {
      cancelled = true;
      window.removeEventListener('resize', syncFallback);
      window.removeEventListener('orientationchange', syncFallback);
      orientation?.removeEventListener('change', syncFallback);
      window.removeEventListener('pointerdown', retryOnGesture, true);
      if (locked) orientation.unlock?.();
      // Tam ekran acik kalir: uygulama butun ekranlarda adres cubugu olmadan gorunur
      root.classList.remove('game-landscape-fallback');
    };
  }, [active, game]);

  return null;
}

/** Oyun masasinda tam ekran (adres cubugu gizli). Yalnizca telefon/tablette; masaustunde dokunulmaz. */
async function enterFullscreen() {
  if (typeof document === 'undefined' || document.fullscreenElement || !isMobileGameDevice()) return;
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
    else await el.webkitRequestFullscreen?.();
  } catch {
    /* tarayici izin vermedi (dokunus gerekir): bir sonraki dokunusta tekrar denenir */
  }
}
