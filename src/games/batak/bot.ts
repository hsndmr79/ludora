// Batak botu: el gucune gore ihale verir, en guclu rengi koz secer, kozu ceker ve elleri toplar.
import type { Card, Rng, Suit } from '../cards';
import { canPass, legalCards, MAX_BID, minBid, rankValue, trickWinner, type BatakState } from './engine';

const SUITS: Suit[] = ['S', 'H', 'D', 'C'];

/** Verilen koz ile bu elin kac el alacaginin tahmini. */
export function estimateTricks(hand: Card[], trump: Suit): number {
  let est = 0;
  for (const suit of SUITS) {
    const cards = hand.filter((c) => c.suit === suit).sort((a, b) => rankValue(b) - rankValue(a));
    const n = cards.length;
    const has = (v: number) => cards.some((c) => rankValue(c) === v);
    if (suit === trump) {
      // Koz: buyukler kesin, uzunluk ek el getirir
      if (has(14)) est += 1;
      if (has(13)) est += n >= 2 ? 1 : 0.5;
      if (has(12)) est += n >= 3 ? 0.9 : 0.4;
      if (has(11)) est += n >= 4 ? 0.7 : 0.2;
      est += Math.max(0, n - 3) * 0.95;
    } else {
      if (has(14)) est += n <= 6 ? 0.95 : 0.7;
      if (has(13)) est += n >= 2 && n <= 5 ? 0.75 : 0.3;
      if (has(12)) est += n >= 3 && n <= 4 ? 0.35 : 0.1;
    }
  }
  // Kisa renkler kozla kesilir
  const trumps = hand.filter((c) => c.suit === trump).length;
  if (trumps >= 3) {
    for (const suit of SUITS) {
      if (suit === trump) continue;
      const n = hand.filter((c) => c.suit === suit).length;
      if (n === 0) est += 0.8;
      else if (n === 1) est += 0.45;
    }
  }
  return est;
}

export function bestTrump(hand: Card[]): { suit: Suit; est: number } {
  let best = { suit: 'S' as Suit, est: -1 };
  for (const suit of SUITS) {
    const est = estimateTricks(hand, suit);
    if (est > best.est) best = { suit, est };
  }
  return best;
}

/** Bot teklifi (0 = pas). */
export function chooseBid(s: BatakState, seat: number, rng: Rng, level: 'easy' | 'normal' = 'normal'): number {
  const { est } = bestTrump(s.hands[seat]);
  const noise = level === 'easy' ? (rng() - 0.5) * 2 : (rng() - 0.5) * 0.6;
  const want = Math.min(MAX_BID, Math.floor(est + noise));
  const min = minBid(s);
  // Tek tur ihale: tahmine yakin teklif verilir (biraz temkinli)
  if (want >= min) return Math.max(min, want - (rng() < 0.5 ? 1 : 0));
  return canPass(s, seat) ? 0 : min;
}

export function chooseTrumpSuit(s: BatakState, seat: number): Suit {
  return bestTrump(s.hands[seat]).suit;
}

/** Kartin rengindeki en buyuk (henuz oynanmamis) kart mi. */
function isTop(s: BatakState, seat: number, c: Card): boolean {
  const gone = new Set([...s.played, ...s.hands[seat], ...s.trick.map((x) => x.card)].map((x) => x.id));
  for (let v = rankValue(c) + 1; v <= 14; v++) {
    const rank = v === 14 ? 'A' : v === 13 ? 'K' : v === 12 ? 'Q' : v === 11 ? 'J' : String(v);
    if (!gone.has(rank + c.suit)) return false;
  }
  return true;
}

const lowest = (cards: Card[], trump: Suit | null) =>
  cards.slice().sort((a, b) => Number(a.suit === trump) - Number(b.suit === trump) || rankValue(a) - rankValue(b))[0];

export function chooseCard(s: BatakState, seat: number, rng: Rng, level: 'easy' | 'normal' = 'normal'): Card {
  const legal = legalCards(s, seat);
  if (legal.length === 1) return legal[0];
  if (level === 'easy' && rng() < 0.3) return legal[Math.floor(rng() * legal.length)];
  const trump = s.trump;
  const hand = s.hands[seat];

  if (!s.trick.length) {
    // Ilk kart: ihaleci kozu ceker (rakiplerde koz kaldikca ve elde en buyuk koz varsa)
    const myTrumps = legal.filter((c) => c.suit === trump).sort((a, b) => rankValue(b) - rankValue(a));
    const outTrumps = 13 - [...s.played, ...hand].filter((c) => c.suit === trump).length;
    if (seat === s.bidder && myTrumps.length && outTrumps > 0 && isTop(s, seat, myTrumps[0])) return myTrumps[0];
    // Kesin el alacak buyuk kart (koz disi)
    const winners = legal.filter((c) => c.suit !== trump && isTop(s, seat, c)).sort((a, b) => rankValue(b) - rankValue(a));
    if (winners.length) return winners[0];
    // Yoksa en uzun koz disi rengin en kucugu
    const plain = legal.filter((c) => c.suit !== trump);
    const pool = plain.length ? plain : legal;
    const bySuit = (su: Suit) => pool.filter((c) => c.suit === su).length;
    return pool.slice().sort((a, b) => bySuit(b.suit) - bySuit(a.suit) || rankValue(a) - rankValue(b))[0];
  }

  // Takip: kazanabiliyorsam en ucuz kazanan kartla al
  const winning = legal.filter((c) => trickWinner([...s.trick, { seat, card: c }], trump)!.seat === seat);
  if (winning.length) {
    const last = s.trick.length === 3;
    const sorted = winning.slice().sort((a, b) => Number(a.suit === trump) - Number(b.suit === trump) || rankValue(a) - rankValue(b));
    if (last) return sorted[0];
    // Arkadan gelenler gecebilir: renk icinde en buyuk kesin kart varsa onu, yoksa en ucuzu
    const sure = sorted.filter((c) => isTop(s, seat, c));
    return sure.length ? sure[0] : sorted[0];
  }
  return lowest(legal, trump);
}
