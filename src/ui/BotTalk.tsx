// Kisilikli botlar: bota karsi oyunlarda her botun bir karakteri var (Cemil Usta huysuz ve tecrubeli,
// Nuri Dayi sakaci, Ayse Abla sakin ve nazik). Botlar sira kendilerine gelince arada laf atar, buyuk
// bir hamlede (pisti, pul kirma) ya da el bitince karakterine gore konusur. Balon botun simgesinden cikar.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

export const PERSONAS = [
  { id: 'usta', name: 'Cemil Usta' },
  { id: 'dayi', name: 'Nuri Dayı' },
  { id: 'abla', name: 'Ayşe Abla' },
] as const;

/** Bot oturan koltuklara karakter atar: koltuk 1 -> Cemil Usta, 2 -> Nuri Dayi, 3 -> Ayse Abla. */
export const personaName = (i: number) => PERSONAS[i % PERSONAS.length].name;

export interface TalkEvent {
  /** Her yeni olayda degisen anahtar */
  id: string | number;
  /** El/oyun bitti: kazanan koltuk (null = berabere) */
  winner?: number | null;
  /** Buyuk hamleyi yapan koltuk (pisti, pul kirma, mars...) */
  big?: number;
}

type Line = 'idle' | 'win' | 'lose' | 'big' | 'ouch';
const QUIET_MS = 7000;

function seatPoint(seat: number) {
  const el = document.querySelector(`[data-seat="${seat}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width) return null;
  const below = r.top + r.height / 2 < window.innerHeight / 2;
  const x = Math.min(window.innerWidth - 115, Math.max(115, r.left + r.width / 2));
  return { x, y: below ? r.bottom + 8 : r.top - 8, below };
}

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

export function BotTalk({ bots, turn, ev }: { bots: number[]; turn: number; ev?: TalkEvent | null }) {
  const { t } = useTranslation();
  const [bubble, setBubble] = useState<{ id: number; text: string; name: string; x: number; y: number; below: boolean } | null>(null);
  const last = useRef(0);
  const off = typeof localStorage !== 'undefined' && localStorage.getItem('ludora.reactMute') === '1';

  const say = (seat: number, line: Line, force = false) => {
    if (off || !bots.includes(seat)) return;
    if (!force && Date.now() - last.current < QUIET_MS) return;
    const persona = PERSONAS[(bots.indexOf(seat)) % PERSONAS.length];
    const lines = t(`botTalk.${persona.id}.${line}`, { returnObjects: true }) as unknown;
    if (!Array.isArray(lines) || !lines.length) return;
    const p = seatPoint(seat);
    if (!p) return;
    last.current = Date.now();
    const id = Date.now();
    setBubble({ id, text: pick(lines as string[]), name: persona.name, x: p.x, y: p.y, below: p.below });
    window.setTimeout(() => setBubble((b) => (b?.id === id ? null : b)), 3200);
  };

  // Sira bota gecince arada bir laf atar
  useEffect(() => {
    if (bots.includes(turn) && Math.random() < 0.18) {
      const id = window.setTimeout(() => say(turn, 'idle'), 300);
      return () => window.clearTimeout(id);
    }
  }, [turn]); // eslint-disable-line react-hooks/exhaustive-deps

  // Buyuk anlar ve el sonu
  useEffect(() => {
    if (!ev) return;
    if (ev.big !== undefined) {
      if (bots.includes(ev.big)) say(ev.big, 'big', true);
      else if (Math.random() < 0.6) say(pick(bots), 'ouch', true);
    } else if (ev.winner !== undefined && ev.winner !== null) {
      if (bots.includes(ev.winner)) say(ev.winner, 'win', true);
      else say(pick(bots), 'lose', true);
    }
  }, [ev?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!bubble) return null;
  return (
    <div className="qreact__layer" aria-live="polite">
      <div key={bubble.id} className={`bottalk ${bubble.below ? 'is-below' : ''}`} style={{ left: bubble.x, top: bubble.y }}>
        <small>{bubble.name}</small>
        <span className="bottalk__say">{bubble.text}</span>
      </div>
    </div>
  );
}
