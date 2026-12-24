// Oyun sonu kutlamasi: konfeti, buyuk "Kazandin!" yazisi, sayarak artan cip ve XP cubugu.
// Hafif: sadece CSS animasyonu (canvas/filtre yok), telefonda GPU'yu yormaz.
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { EmojiText } from './Emoji';
import { useSpectating } from '../online/spectating';
const COLORS = ['#f6d36b', '#ff7a59', '#3ddc84', '#5aa2ff', '#c58cff', '#ffffff'];

/** Ekrana yagan konfeti (birkac saniye sonra kendiliginden kaybolur). */
export function Confetti({ n = 42, ms = 3400 }: { n?: number; ms?: number }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setOn(false), ms);
    return () => window.clearTimeout(id);
  }, [ms]);
  const bits = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        x: Math.random() * 100,
        d: 1.6 + Math.random() * 1.6,
        delay: Math.random() * 0.6,
        c: COLORS[i % COLORS.length],
        r: Math.round(Math.random() * 720 - 360),
        w: 6 + Math.random() * 6,
        drift: Math.round(Math.random() * 80 - 40),
      })),
    [n],
  );
  if (!on) return null;
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <i
          key={i}
          style={{
            left: `${b.x}%`,
            width: b.w,
            height: b.w * 0.45,
            background: b.c,
            animationDuration: `${b.d}s`,
            animationDelay: `${b.delay}s`,
            ['--r' as string]: `${b.r}deg`,
            ['--dx' as string]: `${b.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

/** Sayinin 0'dan hedefe yumusakca artmasi. */
export function CountUp({ to, ms = 1200, format = (v: number) => String(v) }: { to: number; ms?: number; format?: (v: number) => string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{format(v)}</>;
}

/** Bota karsi oyunlarda: oyun bittiginde konfeti + buyuk yazi (1,8 sn), sonra skor penceresi gorunur. */
export function WinFx({ win, text }: { win: boolean; text?: string }) {
  const { t } = useTranslation();
  const watching = useSpectating();
  const [big, setBig] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setBig(false), 1800);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <>
      {(win || watching) && <Confetti />}
      {big && !watching && (
        <div className={`bigmoment ${win ? 'is-win' : 'is-lose'}`} aria-hidden="true">
          <span><EmojiText text={text ?? (win ? `🏆 ${t('fx.youWon')}` : t('fx.nextTime'))} /></span>
        </div>
      )}
    </>
  );
}

/** Oyun icindeki buyuk anlar (PISTI!, OKEY!, MARS!) icin kisa tam ekran yazi. key degisince yeniden oynar. */
export function BigMoment({ text, tone = 'gold' }: { text: string; tone?: 'gold' | 'red' | 'green' }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setOn(false), 1500);
    return () => window.clearTimeout(id);
  }, []);
  if (!on) return null;
  return (
    <div className={`bigmoment bigmoment--${tone}`} aria-live="polite">
      <span><EmojiText text={text} /></span>
    </div>
  );
}

/**
 * Sira suresi halkasi: aktif oyuncunun simgesi etrafinda azalan halka. Sure belge kokune CSS degiskeni
 * olarak yazilir (--tleft: 1 -> 0); son 5 saniyede data-hurry ile kirmiziya doner. Bot oyunlarinda sure yok.
 */
export function useTurnClock(deadline?: number | null) {
  useEffect(() => {
    const el = document.documentElement;
    if (!deadline) {
      el.style.removeProperty('--tsec');
      delete el.dataset.clock;
      delete el.dataset.hurry;
      return;
    }
    const start = Date.now();
    const total = Math.max(1000, deadline - start);
    const tick = () => {
      const left = Math.max(0, deadline - Date.now());
      el.style.setProperty('--tleft', String(left / total));
      el.style.setProperty('--tsec', JSON.stringify(` ${Math.ceil(left / 1000)}`));
      el.dataset.clock = '1';
      if (left <= 5000) el.dataset.hurry = '1';
      else delete el.dataset.hurry;
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => {
      window.clearInterval(id);
      el.style.removeProperty('--tsec');
      delete el.dataset.clock;
      delete el.dataset.hurry;
    };
  }, [deadline]);
}
