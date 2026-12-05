// Hizli tepkiler: masadaki oyuncular tek dokunusla 👏 😂 🔥 gibi tepki gonderir; masadaki herkes
// gonderenin adiyla yukari suzulen balon olarak gorur. Veritabanina yazilmaz (Supabase yayin kanali).
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../net/supabase';
import type { SeatRow } from '../net/rooms';

const EMOJIS = ['👏', '😂', '😮', '😡', '🔥', '👍', '🙏', '😎'];
const GAP_MS = 1500;

interface Bubble {
  id: number;
  name: string;
  e: string;
  x: number;
}

export function QuickReact({ roomId, seats, userId, canSend }: { roomId: string; seats: SeatRow[]; userId: string | null; canSend: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(() => localStorage.getItem('ludora.reactMute') === '1');
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const ch = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(null);
  const last = useRef(0);
  const seatsRef = useRef(seats);
  seatsRef.current = seats;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const show = (uid: string, e: string) => {
    if (!EMOJIS.includes(e)) return;
    const s = seatsRef.current.find((x) => x.user_id === uid);
    if (!s) return; // sadece masada oturanlarin tepkisi
    const b = { id: Date.now() + Math.random(), name: s.name ?? '', e, x: 20 + Math.random() * 60 };
    setBubbles((xs) => [...xs.slice(-5), b]);
    window.setTimeout(() => setBubbles((xs) => xs.filter((y) => y.id !== b.id)), 2400);
  };

  useEffect(() => {
    if (!supabase) return;
    const c = supabase.channel(`react:${roomId}`, { config: { broadcast: { self: false } } });
    c.on('broadcast', { event: 'r' }, ({ payload }) => {
      if (!mutedRef.current && payload && typeof payload.u === 'string' && typeof payload.e === 'string') show(payload.u, payload.e);
    }).subscribe();
    ch.current = c;
    return () => {
      supabase?.removeChannel(c);
      ch.current = null;
    };
  }, [roomId]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (e: string) => {
    if (!userId || Date.now() - last.current < GAP_MS) return;
    last.current = Date.now();
    ch.current?.send({ type: 'broadcast', event: 'r', payload: { u: userId, e } });
    show(userId, e);
    setOpen(false);
  };

  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    localStorage.setItem('ludora.reactMute', m ? '1' : '0');
  };

  return (
    <>
      <div className="qreact__layer" aria-hidden="true">
        {bubbles.map((b) => (
          <div key={b.id} className="qreact__bubble" style={{ left: `${b.x}%` }}>
            <span className="qreact__emoji">{b.e}</span>
            <small>{b.name}</small>
          </div>
        ))}
      </div>
      {canSend && (
        <button className="qreact__btn" onClick={() => setOpen((o) => !o)} aria-label={t('fx.react')} aria-expanded={open}>
          😀
        </button>
      )}
      {open && (
        <div className="qreact__bar" role="menu">
          {EMOJIS.map((e) => (
            <button key={e} role="menuitem" onClick={() => send(e)}>
              {e}
            </button>
          ))}
          <button className="qreact__mute" onClick={toggleMute} aria-label={muted ? t('fx.reactUnmute') : t('fx.reactMute')}>
            {muted ? '🔕' : '🔔'}
          </button>
        </div>
      )}
    </>
  );
}
