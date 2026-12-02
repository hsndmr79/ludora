// Kural tabanli Tavla botu: olasi tum hamle dizilerini dener, ortaya cikan pozisyonu puanlar.

import type { Rng } from '../cards';
import { finalPositions, other, pipCount, type Move, type Player, type TavlaState } from './engine';

export type BotLevel = 'easy' | 'normal';

function mine(b: number[], i: number, p: Player) {
  return p === 0 ? Math.max(0, b[i]) : Math.max(0, -b[i]);
}

/** Pozisyonun p oyuncusu icin degeri (buyuk = iyi). */
export function evaluate(s: TavlaState, p: Player): number {
  const o = other(p);
  const b = s.board;
  let v = 0;

  // Yaris: pip farki
  v += (pipCount(s, o) - pipCount(s, p)) * 1.0;

  // Toplanan pullar ve bardaki rakip
  v += s.off[p] * 6;
  v += s.bar[o] * 9;
  v -= s.bar[p] * 9;

  // Rakip pullarinin bulundugu en ileri konum (bizi vurabilecekler)
  const oppPositions: number[] = [];
  for (let i = 0; i < 24; i++) if (mine(b, i, o)) oppPositions.push(i);
  if (s.bar[o]) oppPositions.push(o === 0 ? 24 : -1);

  const homeOf = (i: number, pl: Player) => (pl === 0 ? i <= 5 : i >= 18);
  let run = 0;
  for (let k = 0; k < 24; k++) {
    // p'nin ilerleme yonune gore sira
    const i = p === 0 ? 23 - k : k;
    const c = mine(b, i, p);
    if (c >= 2) {
      v += homeOf(i, p) ? 3.5 : 1.5; // kapi
      run++;
      if (run >= 3) v += run * 1.2; // ust uste kapilar (blok)
    } else {
      run = 0;
    }
    if (c === 1) {
      // acik pul: rakip 1..12 adim gerisinde mi?
      let danger = 0;
      for (const op of oppPositions) {
        const dist = o === 0 ? op - i : i - op;
        if (dist > 0 && dist <= 6) danger += 3;
        else if (dist > 6 && dist <= 12) danger += 1;
      }
      v -= 1.5 + danger * (homeOf(i, o) ? 1.4 : 1);
    }
  }
  return v;
}

/** En iyi hamle dizisini secer (en az bir hamle varsa). */
export function chooseSequence(s: TavlaState, rng: Rng, level: BotLevel = 'normal'): Move[] {
  const finals = finalPositions(s);
  if (finals.length === 0) return [];
  if (level === 'easy' && rng() < 0.3) return finals[Math.floor(rng() * finals.length)].seq;
  const p = s.turn;
  let best = finals[0].seq;
  let bestV = -Infinity;
  for (const f of finals) {
    const v = evaluate(f.state, p) + rng() * 0.3;
    if (v > bestV) {
      bestV = v;
      best = f.seq;
    }
  }
  return best;
}
