// Basit, kural tabanli Pisti botu. Sadece oyuncunun gorebilecegi bilgiyi kullanir
// (kendi eli, yerdeki acik kartlar, daha once oynanip goruldugu kartlar).

import type { Card, Rank, Rng } from '../cards';
import { wouldCapture, type PistiState } from './engine';

export type BotLevel = 'easy' | 'normal';

const cardPoints = (c: Card) =>
  (c.rank === 'A' ? 1 : 0) + (c.rank === 'J' ? 1 : 0) + (c.id === '10D' ? 3 : 0) + (c.id === '2C' ? 2 : 0);

/** Botun gordugu kartlara gore her degerden kac tanesinin "goruldugunu" sayar. */
function seenCounts(state: PistiState, seat: number): Map<Rank, number> {
  const seen = new Map<Rank, number>();
  const add = (c: Card) => seen.set(c.rank, (seen.get(c.rank) ?? 0) + 1);
  state.hands[seat].forEach(add);
  state.captured.flat().forEach(add);
  state.pile.slice(state.pileHidden).forEach(add);
  return seen;
}

export function chooseCard(state: PistiState, seat: number, rng: Rng, level: BotLevel = 'normal'): Card {
  const hand = state.hands[seat];
  if (hand.length === 0) throw new Error('empty hand');
  if (level === 'easy' && rng() < 0.35) return hand[Math.floor(rng() * hand.length)];

  const pile = state.pile;
  const top = pile.length ? pile[pile.length - 1] : null;
  const pileValue = pile.reduce((s, c) => s + cardPoints(c), 0);

  if (top) {
    // 1) Pisti firsati
    if (pile.length === 1) {
      const same = hand.find((c) => c.rank === top.rank);
      if (same) return same;
    }
    // 2) Ayni degerle alma (Vale harcamadan)
    const sameRank = hand.find((c) => c.rank === top.rank && c.rank !== 'J');
    if (sameRank) return sameRank;
    // 3) Yer degerliyse ya da kalabaliksa Vale ile al
    const jack = hand.find((c) => c.rank === 'J');
    if (jack && (pileValue >= 2 || pile.length >= 4 || hand.length === 1)) return jack;
  }

  // 4) Almadan kart atma: rakibe pisti/alma firsati vermeyecek, puansiz kart sec.
  const seen = seenCounts(state, seat);
  const candidates = hand.filter((c) => c.rank !== 'J' || hand.every((h) => h.rank === 'J'));
  let best = candidates[0];
  let bestScore = -Infinity;
  for (const c of candidates) {
    let score = 0;
    score += (seen.get(c.rank) ?? 0) * 3; // bu degerden cok goruldu -> rakipte olma ihtimali dusuk
    score -= cardPoints(c) * 4; // puanli karti verme
    if (top && wouldCapture(pile, c)) score += 100; // (normalde yukarida yakalanir)
    if (!top) score += (seen.get(c.rank) ?? 0) * 2; // bos yere atilan kart pisti riski tasir
    score += rng() * 0.5; // kucuk rastgelelik
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}
