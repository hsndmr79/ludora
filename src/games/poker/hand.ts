// Texas Hold'em el degerlendirici: 7 karttan en iyi 5 kartlik eli bulur ve karsilastirilabilir bir puan verir.
// Siralama (kucukten buyuge): Yuksek kart, Per, Doper (iki per), Uclu, Kent, Renk, Full, Kare, Flos, Royal Flos.
import type { Card, Rank } from '../cards';

export const HAND_NAMES = ['high', 'pair', 'twoPair', 'trips', 'straight', 'flush', 'full', 'quads', 'straightFlush', 'royal'] as const;
export type HandName = (typeof HAND_NAMES)[number];

const V: Record<Rank, number> = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };
export const cardValue = (c: Card) => V[c.rank];

export interface HandEval {
  /** Karsilastirma puani: buyuk olan kazanir, esitse beraberlik. */
  score: number;
  cat: number;
  name: HandName;
  best: Card[];
}

const enc = (cat: number, kick: number[]) => kick.reduce((a, v) => a * 15 + v, cat) * 15 ** (5 - kick.length);

/** Tam 5 kartlik elin puani. */
export function eval5(cards: Card[]): { score: number; cat: number } {
  const vals = cards.map(cardValue).sort((a, b) => b - a);
  const flush = cards.every((c) => c.suit === cards[0].suit);
  const uniq = [...new Set(vals)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (vals[0] - vals[4] === 4) straightHigh = vals[0];
    else if (vals[0] === 14 && vals[1] === 5) straightHigh = 5; // A-2-3-4-5
  }
  if (straightHigh && flush) {
    const cat = straightHigh === 14 ? 9 : 8;
    return { score: enc(cat, [straightHigh]), cat };
  }
  const counts = new Map<number, number>();
  for (const v of vals) counts.set(v, (counts.get(v) ?? 0) + 1);
  // Gruplar: once adet, sonra deger
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const shape = groups.map((g) => g[1]).join('');
  const gv = groups.map((g) => g[0]);
  if (shape === '41') return { score: enc(7, gv), cat: 7 };
  if (shape === '32') return { score: enc(6, gv), cat: 6 };
  if (flush) return { score: enc(5, vals), cat: 5 };
  if (straightHigh) return { score: enc(4, [straightHigh]), cat: 4 };
  if (shape === '311') return { score: enc(3, gv), cat: 3 };
  if (shape === '221') return { score: enc(2, gv), cat: 2 };
  if (shape === '2111') return { score: enc(1, gv), cat: 1 };
  return { score: enc(0, vals), cat: 0 };
}

/** 5-7 karttan en iyi el (tum 5'li kombinasyonlar denenir). */
export function bestHand(cards: Card[]): HandEval {
  let best: HandEval | null = null;
  const n = cards.length;
  const pick: Card[] = [];
  const rec = (start: number) => {
    if (pick.length === 5) {
      const e = eval5(pick);
      if (!best || e.score > best.score) best = { ...e, name: HAND_NAMES[e.cat], best: pick.slice() };
      return;
    }
    for (let i = start; i <= n - (5 - pick.length); i++) {
      pick.push(cards[i]);
      rec(i + 1);
      pick.pop();
    }
  };
  rec(0);
  return best!;
}
