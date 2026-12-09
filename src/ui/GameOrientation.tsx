import { useEffect } from 'react';
import { isMobileGameDevice } from '../net/gameAccess';

interface GameOrientationProps {
  active: boolean;
}

export function GameOrientation({ active }: GameOrientationProps) {
  useEffect(() => {
    const root = document.documentElement;
    const mobile = isMobileGameDevice();
    const orientation = window.screen.orientation;
    if (!active || !mobile) {
      root.classList.remove('game-landscape-fallback');
      return;
    }

    let cancelled = false;
    let locked = false;
    let pending = false;
    let retryNeeded = true;
    const syncFallback = () => {
      const fallback = window.matchMedia('(orientation: portrait)').matches;
      const changed = root.classList.contains('game-landscape-fallback') !== fallback;
      root.classList.toggle('game-landscape-fallback', fallback);
      if (changed) window.dispatchEvent(new Event('ludora:gameorientationchange'));
    };
    const requestLock = async () => {
      if (pending || cancelled) return;
      pending = true;
      try {
        if (!orientation || typeof orientation.lock !== 'function') {
          retryNeeded = false;
          return;
        }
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
      root.classList.remove('game-landscape-fallback');
    };
  }, [active]);

  return null;
}
