import { useEffect, useRef, useState } from 'react';
import { callGame } from '../net/supabase';
import { useProfile } from '../net/profile';

/** Masa sandigi: oyuncu masada oynarken 10/15/20/30 dk'da bir sandik acilir, az miktarda cip verir.
 *  Satin alinamaz; sadece oynayarak acilir. Sadece bir oyun masasi ekrandayken gorunur. */
interface ChestInfo {
  done: boolean;
  step: number;
  total: number;
  chips: number;
  leftMs: number;
}

const BOARD = '.pisti, .tavla, .okey, .pool, .ch, .rl';
const tz = () => new Date().getTimezoneOffset();

function mmss(ms: number) {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function toast(text: string) {
  document.querySelector('.chesttoast')?.remove();
  const el = document.createElement('div');
  el.className = 'chesttoast';
  el.textContent = text;
  el.setAttribute('role', 'status');
  (document.getElementById('root') ?? document.body).appendChild(el);
  window.setTimeout(() => el.remove(), 2400);
}

export function PlayChest({ active }: { active: boolean }) {
  const prof = useProfile();
  const [onBoard, setOnBoard] = useState(false);
  const [info, setInfo] = useState<ChestInfo | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const base = useRef(0);
  const busy = useRef(false);

  // Masa ekranda mi? (salon listesi degil, gercek masa)
  useEffect(() => {
    if (!active) {
      setOnBoard(false);
      return;
    }
    const tick = () => {
      setOnBoard(!!document.querySelector(`#root :is(${BOARD})`));
      setNow(Date.now());
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [active]);

  // Masaya oturunca sandik durumunu al (sunucu ilk sandigin sayacini baslatir)
  useEffect(() => {
    if (!onBoard) return;
    let off = false;
    callGame<ChestInfo>('chestStatus', { tz: tz() })
      .then((r) => {
        if (off) return;
        base.current = Date.now();
        setInfo(r);
      })
      .catch(() => !off && setInfo(null));
    return () => {
      off = true;
    };
  }, [onBoard]);

  if (!onBoard) return null;
  const chips = prof?.profile?.chips;
  const showChest = !!info && !info.done;
  const left = info ? Math.max(0, info.leftMs - (now - base.current)) : 0;
  const ready = showChest && left <= 0;

  const open = async () => {
    if (!ready || busy.current) return;
    busy.current = true;
    try {
      const r = await callGame<ChestInfo & { chips: number }>('chestOpen', { tz: tz() });
      toast(`🎁 +${r.chips.toLocaleString()} 🪙`);
      base.current = Date.now();
      setInfo({ done: r.done, step: r.step, total: r.total, chips: 0, leftMs: r.leftMs });
      prof?.refresh().catch(() => {});
    } catch {
      // Sayac sunucuyla uyusmadiysa durumu yeniden al
      callGame<ChestInfo>('chestStatus', { tz: tz() })
        .then((r) => {
          base.current = Date.now();
          setInfo(r);
        })
        .catch(() => {});
    } finally {
      busy.current = false;
    }
  };

  // Masa ustu bilgi seridi (Gemini ornegi): sol ustte cip sayisi ve masa sandigi. Satin alma yok.
  return (
    <div className="tablehud">
      {typeof chips === 'number' && (
        <span className="tablehud__chips" aria-label={`${chips.toLocaleString()} 🪙`}>
          <span className="tablehud__coin" aria-hidden="true">🪙</span>
          {chips.toLocaleString()}
        </span>
      )}
      {showChest && info && (
        <button type="button" className={`playchest ${ready ? 'is-ready' : ''}`} onClick={open} aria-label={`🎁 ${info.step + 1}/${info.total}`}>
          <span className="playchest__icon" aria-hidden="true">🎁</span>
          <span className="playchest__time">{ready ? `+${info.chips}` : mmss(left)}</span>
        </button>
      )}
    </div>
  );
}
