// Kural tabanli 101 Okey botu. Hamleleri adim adim (eylem listesi) olarak uretir.
import type { Rng } from '../cards';
import { isJoker, pairsInfo, type Tile } from '../okey/tiles';
import { canAttach, penaltyValue } from './melds';
import { bestPointMelds } from './solver';
import {
  attach,
  swapOkey,
  canSwapOkey,
  canTakeDiscard,
  discardPenalty,
  discardTop,
  isAttachable,
  layMeld,
  open,
  type Okey101State,
} from './engine';

export type BotAction =
  | { type: 'draw' }
  | { type: 'take' }
  | { type: 'return' }
  | { type: 'open'; groups: string[][]; kind: 'melds' | 'pairs' }
  | { type: 'lay'; ids: string[] }
  | { type: 'layMany'; groups: string[][] }
  | { type: 'attach'; tileId: string; meldId: number }
  | { type: 'swap'; tileId: string; meldId: number }
  | { type: 'discard'; tileId: string };

/** Cekme karari. */
export function planDraw(s: Okey101State, seat: number): BotAction {
  if (!canTakeDiscard(s, seat)) return { type: 'draw' };
  const top = discardTop(s, seat)!;
  const hand = [...s.hands[seat], top];
  const opened = s.opened[seat];
  if (!opened) {
    const r = bestPointMelds(hand, s.okey);
    if (r.points >= 101 && r.used < hand.length && r.melds.some((m) => m.some((t) => t.id === top.id))) return { type: 'take' };
    return { type: 'draw' };
  }
  if (opened === 'melds') {
    if (isAttachable(s, top)) return { type: 'take' };
    const r = bestPointMelds(hand, s.okey);
    if (r.used < hand.length && r.melds.some((m) => m.some((t) => t.id === top.id))) return { type: 'take' };
    return { type: 'draw' };
  }
  // ciftle acmis: cift olusturuyorsa ya da islenebiliyorsa
  if (isAttachable(s, top)) return { type: 'take' };
  const pi = pairsInfo(hand, s.okey);
  if (pi.groups.some((g) => g.length === 2 && g.some((t) => t.id === top.id)) && hand.length > 2) return { type: 'take' };
  return { type: 'draw' };
}

/** Oyun asamasi: ac / koy / isle ve en sonda at. Eylemleri sirayla uretir (durumu taklit ederek). */
export function planPlay(s0: Okey101State, seat: number, rng: Rng): BotAction[] {
  const actions: BotAction[] = [];
  let s = s0;

  // 1) Acma
  if (!s.opened[seat]) {
    const hand = s.hands[seat];
    const r = bestPointMelds(hand, s.okey);
    if (r.points >= 101 && r.used < hand.length) {
      const groups = r.melds.map((m) => m.map((t) => t.id));
      actions.push({ type: 'open', groups, kind: 'melds' });
      s = open(s, seat, groups, 'melds');
    } else {
      const pi = pairsInfo(hand, s.okey);
      const pairGroups = pi.groups.filter((g) => g.length === 2);
      if (pairGroups.length >= 5 && pairGroups.length * 2 < hand.length && pairGroups.length >= 6 - (s.pile.length < 20 ? 1 : 0)) {
        const groups = pairGroups.map((g) => g.map((t) => t.id));
        actions.push({ type: 'open', groups, kind: 'pairs' });
        s = open(s, seat, groups, 'pairs');
      }
    }
    if (!s.opened[seat] && s.mustUse) {
      actions.push({ type: 'return' });
      return actions; // geri koyduktan sonra ortadan cekilecek
    }
  }

  // 2) Acmissa: yeni perler ve isleme
  if (s.opened[seat]) {
    let progress = true;
    let guard = 0;
    while (progress && guard++ < 30) {
      progress = false;
      const hand = s.hands[seat];
      if (s.opened[seat] === 'melds') {
        const r = bestPointMelds(hand, s.okey);
        for (const m of r.melds) {
          if (s.hands[seat].length - m.length < 1) continue;
          if (!m.every((t) => s.hands[seat].some((h) => h.id === t.id))) continue;
          actions.push({ type: 'lay', ids: m.map((t) => t.id) });
          s = layMeld(s, seat, m.map((t) => t.id));
          progress = true;
        }
      } else {
        const pi = pairsInfo(hand, s.okey);
        for (const g of pi.groups) {
          if (g.length !== 2 || s.hands[seat].length - 2 < 1) continue;
          actions.push({ type: 'lay', ids: g.map((t) => t.id) });
          s = layMeld(s, seat, g.map((t) => t.id));
          progress = true;
        }
      }
      // isleme (okeyi isleme; once normal taslar)
      for (const t of s.hands[seat].slice()) {
        if (s.hands[seat].length <= 1) break;
        if (isJoker(t, s.okey)) continue;
        const meld = s.table.find((m) => m.kind !== 'pair' && canAttach(m.tiles, t, s.okey));
        if (meld) {
          actions.push({ type: 'attach', tileId: t.id, meldId: meld.id });
          s = attach(s, seat, t.id, meld.id);
          progress = true;
        }
      }
      // yerdeki okeyi al (baska oyuncunun okeyi ise)
      for (const m of s.table) {
        if (m.jokerOwner === seat) continue;
        for (const t of s.hands[seat]) {
          if (canSwapOkey(s, seat, t.id, m.id)) {
            actions.push({ type: 'swap', tileId: t.id, meldId: m.id });
            s = swapOkey(s, seat, t.id, m.id);
            progress = true;
            break;
          }
        }
      }
    }
  }

  // Yandan alinan tas hala eldeyse ve hicbir sey konmadiysa geri koy
  if (s.mustUse) {
    if (!s.laidThisTurn) {
      actions.push({ type: 'return' });
      return actions;
    }
    // son care: islemeyi dene
    const t = s.hands[seat].find((x) => x.id === s.mustUse)!;
    const meld = s.table.find((m) => m.kind !== 'pair' && canAttach(m.tiles, t, s.okey));
    if (meld && s.hands[seat].length > 1) {
      actions.push({ type: 'attach', tileId: t.id, meldId: meld.id });
      s = attach(s, seat, t.id, meld.id);
    }
  }

  // 3) At
  actions.push({ type: 'discard', tileId: chooseDiscard(s, seat, rng) });
  return actions;
}


function chooseDiscard(s: Okey101State, seat: number, rng: Rng): string {
  const hand = s.hands[seat];
  if (hand.length === 1) return hand[0].id;
  const candidates = hand.filter((t) => !isJoker(t, s.okey));
  const safe = candidates.filter((t) => discardPenalty(s, seat, t.id) === 0);
  const pool = safe.length ? safe : candidates.length ? candidates : hand;
  if (s.opened[seat]) {
    // Acmissa: elde kalan ceza en az olsun -> en buyuk degerli tasi at
    return pool.slice().sort((a, b) => penaltyValue(b, s.okey) - penaltyValue(a, s.okey))[0].id;
  }
  // Acmamissa: acmaya en yakin eli koru
  let best: Tile = pool[0];
  let bestV = -Infinity;
  for (const t of pool) {
    const rest = hand.filter((x) => x.id !== t.id);
    const v = bestPointMelds(rest, s.okey).points + pairsInfo(rest, s.okey).groups.filter((g) => g.length === 2).length * 4 + rng() * 0.5;
    if (v > bestV) {
      bestV = v;
      best = t;
    }
  }
  return best.id;
}
