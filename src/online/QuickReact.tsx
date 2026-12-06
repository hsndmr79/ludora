// Hizli tepkiler: masadaki oyuncular tek dokunusla tepki gonderir.
// - Tepki (👏 😂 🔥 ...): gonderenin simgesinden yukari suzulur.
// - Atilanlar (🍅 🥚 🌹 💋 ⚡): gonderenden secilen oyuncuya yay cizerek ucar, carpinca efekt yapar
//   (domates ezilir, yumurta kirilir, gul yapraklari sacilir...).
// Veritabanina yazilmaz (Supabase yayin kanali). Herkes ayni animasyonu gorur.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../net/supabase';
import type { SeatRow } from '../net/rooms';
import { play } from '../ui/sfx';
import { STICKERS, Sticker } from '../ui/Stickers';
import { ReactIcon } from '../ui/ReactIcons';

import { Emo, EmojiText } from '../ui/Emoji';
const EMOJIS = ['👏', '😂', '😮', '😡', '🔥', '👍', '🙏', '😎'];
const THROWS = ['☕', '🍅', '🥚', '🌹', '💋', '⚡'];
const IMPACT: Record<string, string> = { '☕': 'tea', '🍅': 'splat-red', '🥚': 'splat-yellow', '🌹': 'petals', '💋': 'pop', '⚡': 'flash' };
/** Oyuna ozel laflar (konusma balonu olarak cikar). */
const PHRASES: Record<string, string[]> = {
  tavla: ['sesbes', 'marsOldun', 'kapiKapandi', 'pulKirildi', 'zarSeni'],
  okey: ['okeyBende', 'cifteGidiyorum', 'gosterge', 'tasVer', 'bitiyorum'],
  okey101: ['actim', 'isledim', 'cezaYedin', 'okeyBende', 'bitiyorum'],
  pisti: ['pisti', 'valeBenden', 'yerdekilerBenim', 'kartSay', 'sansli'],
  batak: ['ihaleBenim', 'kozCek', 'battin', 'elBenim', 'sansli'],
  poker: ['blof', 'gordum', 'allinGeliyor', 'guzelEl', 'sansli'],
};
const isSticker = (e: string) => e.startsWith('s:') && (STICKERS as readonly string[]).includes(e.slice(2));
const isPhrase = (e: string) => e.startsWith('p:') && Object.values(PHRASES).some((l) => l.includes(e.slice(2)));
const GAP_MS = 1500;
const FLY_MS = 750;

interface Fx {
  id: number;
  e: string;
  name: string;
  kind: 'float' | 'fly';
  x: number;
  y: number;
  tx?: number;
  ty?: number;
  hit?: boolean;
}

/** Koltugun ekrandaki simgesi (oyun tahtalari avatarlara data-seat yazar). */
function seatPoint(seat: number | undefined) {
  if (seat === undefined) return null;
  const el = document.querySelector(`[data-seat="${seat}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function QuickReact({ roomId, seats, userId, canSend, game }: { roomId: string; seats: SeatRow[]; userId: string | null; canSend: boolean; game?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => localStorage.getItem('ludora.reactMute') === '1');
  const [fx, setFx] = useState<Fx[]>([]);
  const ch = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(null);
  const last = useRef(0);
  const seatsRef = useRef(seats);
  seatsRef.current = seats;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const mySeat = seats.find((s) => s.user_id === userId)?.seat;
  const others = seats.filter((s) => s.seat !== mySeat && (s.user_id || s.is_bot));

  const show = (uid: string, e: string, to?: number) => {
    if (!EMOJIS.includes(e) && !THROWS.includes(e) && !isPhrase(e) && !isSticker(e)) return;
    const s = seatsRef.current.find((x) => x.user_id === uid);
    if (!s) return; // sadece masada oturanlarin tepkisi
    const from = seatPoint(s.seat) ?? { x: window.innerWidth * (0.2 + Math.random() * 0.6), y: window.innerHeight * 0.7 };
    const id = Date.now() + Math.random();
    const target = THROWS.includes(e) ? seatPoint(to) : null;
    if (target) {
      setFx((xs) => [...xs.slice(-6), { id, e, name: s.name ?? '', kind: 'fly', x: from.x, y: from.y, tx: target.x, ty: target.y }]);
      window.setTimeout(() => {
        setFx((xs) => xs.map((f) => (f.id === id ? { ...f, hit: true } : f)));
        play(e === '🌹' || e === '💋' || e === '☕' ? 'gift' : 'chip');
      }, FLY_MS);
      window.setTimeout(() => setFx((xs) => xs.filter((f) => f.id !== id)), FLY_MS + 1300);
    } else {
      setFx((xs) => [...xs.slice(-6), { id, e, name: s.name ?? '', kind: 'float', x: from.x, y: from.y }]);
      window.setTimeout(() => setFx((xs) => xs.filter((f) => f.id !== id)), e.startsWith('p:') || e.startsWith('s:') ? 3000 : 2400);
    }
  };

  useEffect(() => {
    if (!supabase) return;
    const c = supabase.channel(`react:${roomId}`, { config: { broadcast: { self: false } } });
    c.on('broadcast', { event: 'r' }, ({ payload }) => {
      if (mutedRef.current || !payload || typeof payload.u !== 'string' || typeof payload.e !== 'string') return;
      show(payload.u, payload.e, Number.isInteger(payload.to) ? payload.to : undefined);
    }).subscribe();
    ch.current = c;
    return () => {
      supabase?.removeChannel(c);
      ch.current = null;
    };
  }, [roomId]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (e: string, to?: number) => {
    if (!userId || Date.now() - last.current < GAP_MS) return;
    last.current = Date.now();
    ch.current?.send({ type: 'broadcast', event: 'r', payload: { u: userId, e, to } });
    show(userId, e, to);
    setOpen(false);
    setPick(null);
  };

  const throwAt = (e: string) => {
    if (others.length === 1) send(e, others[0].seat);
    else setPick(e);
  };

  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    localStorage.setItem('ludora.reactMute', m ? '1' : '0');
  };

  return (
    <>
      <div className="qreact__layer" aria-hidden="true">
        {fx.map((f) =>
          f.kind === 'float' ? (
            <div key={f.id} className={`qreact__bubble ${f.e.startsWith('p:') ? 'is-say' : f.e.startsWith('s:') ? 'is-sticker' : ''}`} style={{ left: f.x, top: f.y }}>
              {f.e.startsWith('p:') ? (
                <span className="qreact__say"><EmojiText text={t(`say.${f.e.slice(2)}`)} /></span>
              ) : f.e.startsWith('s:') ? (
                <Sticker id={f.e.slice(2)} size={84} />
              ) : (
                <span className="qreact__emoji"><ReactIcon e={f.e} size={54} className="ricon--pop" /></span>
              )}
              <small>{f.name}</small>
            </div>
          ) : (
            <div
              key={f.id}
              className={`qthrow ${f.hit ? `is-hit qthrow--${IMPACT[f.e] ?? 'pop'}` : ''}`}
              style={{ left: f.tx, top: f.ty, ['--fx' as string]: `${f.x - f.tx!}px`, ['--fy' as string]: `${f.y - f.ty!}px` }}
            >
              <span className="qthrow__item"><ReactIcon e={f.e} size={40} /></span>
              {f.hit && <span className="qthrow__impact" />}
              {f.hit && f.e === '☕' && <span className="qthrow__tea">{t('fx.teaFor', { name: f.name })}</span>}
              {f.hit && f.e === '🌹' && (
                <span className="qthrow__petals">
                  {Array.from({ length: 8 }, (_, i) => (
                    <i key={i} style={{ ['--a' as string]: `${i * 45}deg` }} />
                  ))}
                </span>
              )}
            </div>
          ),
        )}
      </div>
      {canSend && (
        <button className="qreact__btn" onClick={() => (setOpen((o) => !o), setPick(null))} aria-label={t('fx.react')} aria-expanded={open}>
          <ReactIcon e="😂" size={30} />
        </button>
      )}
      {open && (
        <div className="qreact__bar" role="menu">
          {!pick ? (
            <>
              <div className="qreact__grid">
                {EMOJIS.map((e) => (
                  <button key={e} role="menuitem" onClick={() => send(e)} aria-label={e}>
                    <ReactIcon e={e} size={32} />
                  </button>
                ))}
              </div>
              <div className="qreact__stickers">
                {STICKERS.map((k) => (
                  <button key={k} role="menuitem" onClick={() => send(`s:${k}`)} aria-label={t(`stk.${k}`)} title={t(`stk.${k}`)}>
                    <Sticker id={k} size={40} />
                  </button>
                ))}
              </div>
              {game && PHRASES[game] && (
                <div className="qreact__says">
                  {PHRASES[game].map((k) => (
                    <button key={k} role="menuitem" onClick={() => send(`p:${k}`)}>
                      <EmojiText text={t(`say.${k}`)} />
                    </button>
                  ))}
                </div>
              )}
              {others.length > 0 && (
                <>
                  <small className="qreact__label">{t('fx.throw')}</small>
                  <div className="qreact__grid qreact__grid--throw">
                    {THROWS.map((e) => (
                      <button key={e} role="menuitem" onClick={() => throwAt(e)} aria-label={e}>
                        <ReactIcon e={e} size={32} />
                      </button>
                    ))}
                  </div>
                </>
              )}
              <button className="qreact__mute" onClick={toggleMute} aria-label={muted ? t('fx.reactUnmute') : t('fx.reactMute')}>
                <Emo e={muted ? '🔕' : '🔔'} /> <small>{muted ? t('fx.reactUnmute') : t('fx.reactMute')}</small>
              </button>
            </>
          ) : (
            <>
              <small className="qreact__label">
                <ReactIcon e={pick} size={22} /> {t('fx.throwAt')}
              </small>
              <div className="qreact__targets">
                {others.map((s) => (
                  <button key={s.seat} onClick={() => send(pick, s.seat)}>
                    {s.name ?? '?'}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
