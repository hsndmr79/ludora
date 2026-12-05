// El basi toreni (Okey/101): ortada yuzu kapali taslar karisir, sonra dorder dorder oyunculara kayar.
// Oyunu engellemez (dokunuslara kapali katman), ~1,8 sn surer. Konumlar ekrandaki simgelerden (data-seat) alinir.
import { useEffect, useMemo, useState } from 'react';

interface Props {
  seats: number[];
  /** Merkez (deste) elemani; yoksa ekran ortasi. */
  centerSelector?: string;
}

export function DealFx({ seats, centerSelector = '.ofelt' }: Props) {
  const [phase, setPhase] = useState<'mix' | 'deal' | 'done'>('mix');
  const geo = useMemo(() => {
    const c = document.querySelector(centerSelector)?.getBoundingClientRect();
    const cx = c ? c.left + c.width / 2 : window.innerWidth / 2;
    const cy = c ? c.top + c.height / 2 : window.innerHeight / 2;
    const to = seats.map((s) => {
      const r = document.querySelector(`[data-seat="${s}"]`)?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2 - cx, y: r.top + r.height / 2 - cy } : { x: 0, y: 200 };
    });
    return { cx, cy, to };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const tiles = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        mx: Math.round(Math.random() * 70 - 35),
        my: Math.round(Math.random() * 50 - 25),
        mr: Math.round(Math.random() * 120 - 60),
        seat: i % seats.length,
        delay: Math.floor(i / seats.length) * 110 + (i % seats.length) * 25,
      })),
    [seats.length],
  );
  useEffect(() => {
    const a = window.setTimeout(() => setPhase('deal'), 750);
    const b = window.setTimeout(() => setPhase('done'), 1900);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);
  if (phase === 'done') return null;
  return (
    <div className={`dealfx is-${phase}`} style={{ left: geo.cx, top: geo.cy }} aria-hidden="true">
      {tiles.map((t, i) => {
        const dst = geo.to[t.seat];
        return (
          <i
            key={i}
            style={{
              ['--mx' as string]: `${t.mx}px`,
              ['--my' as string]: `${t.my}px`,
              ['--mr' as string]: `${t.mr}deg`,
              ['--tx' as string]: `${dst.x}px`,
              ['--ty' as string]: `${dst.y}px`,
              animationDelay: phase === 'deal' ? `${t.delay}ms` : `${i * 15}ms`,
            }}
          />
        );
      })}
    </div>
  );
}
