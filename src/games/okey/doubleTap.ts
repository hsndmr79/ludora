// Cift dokunus: ayni hedefe kisa surede iki dokunus = islem. Tek dokunusta istege bagli ipucu.
import { useCallback, useEffect, useRef } from 'react';

const GAP_MS = 380;

export function useDoubleTap() {
  const last = useRef<{ key: string; at: number } | null>(null);
  const single = useRef<number | null>(null);
  useEffect(() => () => {
    if (single.current) window.clearTimeout(single.current);
  }, []);
  /** Ikinci dokunussa onDouble calisir; tek kalirsa (GAP_MS sonra) onSingle. Cift ise true doner. */
  return useCallback((key: string, onDouble: () => void, onSingle?: () => void) => {
    const now = Date.now();
    if (single.current) {
      window.clearTimeout(single.current);
      single.current = null;
    }
    if (last.current && last.current.key === key && now - last.current.at < GAP_MS) {
      last.current = null;
      onDouble();
      return true;
    }
    last.current = { key, at: now };
    if (onSingle) single.current = window.setTimeout(() => ((single.current = null), onSingle()), GAP_MS);
    return false;
  }, []);
}
