// Kural tabanli Okey botu.

import type { Rng } from '../cards';
import { canShowIndicator, finishKindIf, takeableDiscard, type FinishKind, type OkeyState } from './engine';
import { bestMelds, isJoker, pairsInfo, valueOf, type OkeyValue, type Tile } from './tiles';

/** Elin "iyiligi": perlerde kullanilan taslar + yarim perler (ikili seri/grup) + cift potansiyeli. */
export function handValue(tiles: Tile[], okey: OkeyValue): number {
  const { covered, leftovers } = bestMelds(tiles, okey);
  let v = covered * 10;
  // Kalan taslar arasindaki yarim perler
  const vals = leftovers.map((t) => valueOf(t, okey)).filter((x): x is OkeyValue => !!x);
  for (let i = 0; i < vals.length; i++) {
    for (let k = i + 1; k < vals.length; k++) {
      const a = vals[i];
      const b = vals[k];
      if (a.color === b.color && Math.abs(a.num - b.num) <= 2 && a.num !== b.num) v += 3;
      else if (a.num === b.num && a.color !== b.color) v += 3;
    }
  }
  // Cift potansiyeli (7 cifte yakin eller icin)
  const p = pairsInfo(tiles, okey).pairs;
  if (p >= 5) v += (p - 4) * 6;
  // Jokerler degerlidir
  v += tiles.filter((t) => isJoker(t, okey)).length * 4;
  return v;
}

export type BotDraw = 'pile' | 'discard';

export function chooseDraw(s: OkeyState, seat: number, rng: Rng): BotDraw {
  const top = takeableDiscard(s, seat);
  if (!top) return 'pile';
  if (isJoker(top, s.okey)) return 'discard';
  const hand = s.hands[seat];
  const before = bestDiscardValue(hand, s.okey);
  const after = bestDiscardValue([...hand, top], s.okey, top.id);
  return after > before + 4 + rng() * 2 ? 'discard' : 'pile';
}

/** 15 taslik bir elde, bir tas atildiktan sonraki en iyi deger. */
function bestDiscardValue(tiles: Tile[], okey: OkeyValue, mustKeep?: string): number {
  if (tiles.length <= 14) return handValue(tiles, okey);
  let best = -Infinity;
  for (const t of tiles) {
    if (t.id === mustKeep || isJoker(t, okey)) continue;
    const v = handValue(
      tiles.filter((x) => x.id !== t.id),
      okey,
    );
    if (v > best) best = v;
  }
  return best;
}

export interface BotDiscard {
  tileId: string;
  finish: FinishKind | null;
}

export function chooseDiscard(s: OkeyState, seat: number, rng: Rng): BotDiscard {
  const hand = s.hands[seat];
  // 1) Bitirebiliyor muyuz? En degerli bitisi sec.
  const order: FinishKind[] = ['pairsOkey', 'okey', 'pairs', 'normal'];
  let bestFinish: { id: string; kind: FinishKind } | null = null;
  for (const t of hand) {
    const k = finishKindIf(s, seat, t.id);
    if (k && (!bestFinish || order.indexOf(k) < order.indexOf(bestFinish.kind))) bestFinish = { id: t.id, kind: k };
  }
  if (bestFinish) return { tileId: bestFinish.id, finish: bestFinish.kind };

  // 2) En az ise yarayan tasi at (okey asla atilmaz)
  let best: Tile | null = null;
  let bestV = -Infinity;
  for (const t of hand) {
    if (isJoker(t, s.okey)) continue;
    const v =
      handValue(
        hand.filter((x) => x.id !== t.id),
        s.okey,
      ) +
      rng() * 0.5;
    if (v > bestV) {
      bestV = v;
      best = t;
    }
  }
  return { tileId: (best ?? hand[0]).id, finish: null };
}

export const botShouldShow = (s: OkeyState, seat: number) => canShowIndicator(s, seat);
