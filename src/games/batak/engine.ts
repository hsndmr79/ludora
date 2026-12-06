// Ihaleli Batak kural motoru - saf fonksiyonlar (tarayicida pratik, sunucuda cevrimici).
//
// - 4 oyuncu, tekli (esli degil). 52 kart, herkese 13 kart. Sira sagdaki oyuncuya gecer (0 -> 1 -> 2 -> 3).
// - Ihale: dagitanin sagindaki oyuncudan baslayarak herkes bir kez soz alir: 5-13 arasi, oncekinden
//   yuksek bir teklif ya da Pas. Ilk uc oyuncu pas gecerse dagitan en az 5 almak zorundadir.
// - Ihaleyi alan kozu (Maca, Kupa, Karo, Sinek) secer ve ilk kartı o atar.
// - Atilan renge uymak zorunludur; uyarken masadaki en yuksek kartı gecebiliyorsan gecmek zorundasin
//   (yukseltme zorunlu). Renk yoksa koz atmak zorunludur; masada koz varsa ve gecebiliyorsan daha buyuk
//   koz atmalisin. Koz da yoksa istedigin karti atarsin.
// - Koz, ilk kez bir oyuncu koz atana kadar (koz kirilana kadar) yerden acilamaz; elinde sadece koz varsa acilir.
// - Puan: ihaleyi tutturan aldigi el sayisi kadar arti alir, tutturamayan ihale kadar eksi (batar).
//   Diger oyuncular aldiklari el sayisi kadar arti alir.
// - Masa kurucusunun sectigi el sayisi oynanir; en yuksek toplam puan kazanir.

import { createDeck, shuffle, type Card, type Rank, type Rng, type Suit } from '../cards';

export const PLAYERS = 4;
export const MIN_BID = 5;
export const MAX_BID = 13;
export const HAND_OPTIONS = [3, 5, 7, 11] as const;

export interface BatakConfig {
  /** Oynanacak el sayisi. */
  hands: number;
}

export const DEFAULT_BATAK: BatakConfig = { hands: 5 };

export type BatakPhase = 'bid' | 'trump' | 'play' | 'handOver' | 'gameOver';

export interface TrickCard {
  seat: number;
  card: Card;
}

export interface HandSummary {
  bidder: number;
  bid: number;
  trump: Suit;
  tricks: number[];
  made: boolean;
  deltas: number[];
}

export interface BatakEvent {
  type: 'bid' | 'trump' | 'play' | 'trick';
  seat: number;
  bid?: number; // 0 = pas
  suit?: Suit;
  card?: Card;
}

export interface BatakState {
  config: BatakConfig;
  hands: Card[][];
  dealer: number;
  turn: number;
  phase: BatakPhase;
  /** Teklifler: null = henuz soz almadi, 0 = pas, sayi = teklif. */
  bids: (number | null)[];
  bidder: number | null;
  bid: number;
  trump: Suit | null;
  trumpBroken: boolean;
  /** Masadaki el (en fazla 4 kart). */
  trick: TrickCard[];
  /** Son tamamlanan el (ekranda kisa sure gosterilir). */
  lastTrick: { cards: TrickCard[]; winner: number } | null;
  /** Bu elde oynanmis kartlar (botlar ve kart sayaci icin). */
  played: Card[];
  tricks: number[];
  scores: number[];
  handNo: number;
  moves: number;
  lastHand: HandSummary | null;
  lastEvent: BatakEvent | null;
  winner: number | null;
}

export class BatakError extends Error {}

export const nextSeat = (s: number) => (s + 1) % PLAYERS;

const VALUE: Record<Rank, number> = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };
export const rankValue = (c: Card) => VALUE[c.rank];

const SUIT_ORDER: Suit[] = ['S', 'H', 'C', 'D'];
/** Eli renklere gore (siyah/kirmizi sirali) ve buyukten kucuge dizer. */
export function sortHand(hand: Card[], trump?: Suit | null): Card[] {
  const order = trump ? [trump, ...SUIT_ORDER.filter((s) => s !== trump)] : SUIT_ORDER;
  return hand.slice().sort((a, b) => order.indexOf(a.suit) - order.indexOf(b.suit) || rankValue(b) - rankValue(a));
}

export function normalizeConfig(raw: unknown): BatakConfig {
  const h = Number((raw as Partial<BatakConfig> | null)?.hands);
  return { hands: (HAND_OPTIONS as readonly number[]).includes(h) ? h : DEFAULT_BATAK.hands };
}

export function newGame(config: BatakConfig, rng: Rng, dealer = PLAYERS - 1): BatakState {
  const base: BatakState = {
    config,
    hands: [],
    dealer,
    turn: 0,
    phase: 'bid',
    bids: [],
    bidder: null,
    bid: 0,
    trump: null,
    trumpBroken: false,
    trick: [],
    lastTrick: null,
    played: [],
    tricks: Array(PLAYERS).fill(0),
    scores: Array(PLAYERS).fill(0),
    handNo: 0,
    moves: 0,
    lastHand: null,
    lastEvent: null,
    winner: null,
  };
  return deal(base, rng);
}

function deal(prev: BatakState, rng: Rng): BatakState {
  const deck = shuffle(createDeck(), rng);
  const hands = Array.from({ length: PLAYERS }, (_, i) => sortHand(deck.slice(i * 13, i * 13 + 13)));
  return {
    ...prev,
    hands,
    turn: nextSeat(prev.dealer),
    phase: 'bid',
    bids: Array(PLAYERS).fill(null),
    bidder: null,
    bid: 0,
    trump: null,
    trumpBroken: false,
    trick: [],
    lastTrick: null,
    played: [],
    tricks: Array(PLAYERS).fill(0),
    handNo: prev.handNo + 1,
    lastEvent: null,
  };
}

export const highestBid = (s: BatakState) => Math.max(0, ...s.bids.map((b) => b ?? 0));

/** Bu oyuncu pas gecebilir mi (ilk uc pas gectiyse dagitan gecemez). */
export function canPass(s: BatakState, seat: number): boolean {
  return !(seat === s.dealer && highestBid(s) === 0);
}

/** Gecerli en kucuk teklif. */
export const minBid = (s: BatakState) => Math.max(MIN_BID, highestBid(s) + 1);

export function placeBid(s: BatakState, seat: number, bid: number): BatakState {
  if (s.phase !== 'bid') throw new BatakError('not bidding');
  if (seat !== s.turn) throw new BatakError('not your turn');
  const b = Math.floor(Number(bid));
  if (b === 0) {
    if (!canPass(s, seat)) throw new BatakError('dealer must bid');
  } else if (!(b >= minBid(s) && b <= MAX_BID)) throw new BatakError('bad bid');
  const bids = s.bids.slice();
  bids[seat] = b;
  const next: BatakState = { ...s, bids, moves: s.moves + 1, lastEvent: { type: 'bid', seat, bid: b } };
  // Herkes soz aldi mi? (dagitan en son konusur)
  if (seat === s.dealer) {
    const top = highestBid(next);
    const bidder = bids.indexOf(top);
    return { ...next, phase: 'trump', bidder, bid: top, turn: bidder };
  }
  return { ...next, turn: nextSeat(seat) };
}

export function chooseTrump(s: BatakState, seat: number, suit: Suit): BatakState {
  if (s.phase !== 'trump') throw new BatakError('not choosing trump');
  if (seat !== s.bidder) throw new BatakError('not bidder');
  if (!['S', 'H', 'D', 'C'].includes(suit)) throw new BatakError('bad suit');
  const hands = s.hands.map((h) => sortHand(h, suit));
  return { ...s, hands, trump: suit, phase: 'play', turn: seat, moves: s.moves + 1, lastEvent: { type: 'trump', seat, suit } };
}

/** Masadaki elde su an kazanan kart. */
export function trickWinner(trick: TrickCard[], trump: Suit | null): TrickCard | null {
  if (!trick.length) return null;
  const led = trick[0].card.suit;
  let best = trick[0];
  for (const tc of trick.slice(1)) {
    const c = tc.card;
    const b = best.card;
    if (c.suit === b.suit) {
      if (rankValue(c) > rankValue(b)) best = tc;
    } else if (c.suit === trump && b.suit !== trump) best = tc;
    else if (c.suit === led && b.suit !== trump && b.suit !== led) best = tc;
  }
  return best;
}

/** Oyuncunun su an atabilecegi kartlar (kurallar: renge uy, yukselt, koz cak). */
export function legalCards(s: BatakState, seat: number): Card[] {
  const hand = s.hands[seat];
  if (s.phase !== 'play' || seat !== s.turn) return [];
  const trump = s.trump;
  if (!s.trick.length) {
    // Koz kirilmadiysa koz acilamaz (elde sadece koz yoksa)
    if (!s.trumpBroken && trump) {
      const non = hand.filter((c) => c.suit !== trump);
      if (non.length) return non;
    }
    return hand;
  }
  const led = s.trick[0].card.suit;
  const win = trickWinner(s.trick, trump)!.card;
  const same = hand.filter((c) => c.suit === led);
  if (same.length) {
    // Renge uy; masa kozlanmadiysa (ya da atilan renk kozsa) gecebiliyorsan gec
    if (win.suit === led) {
      const higher = same.filter((c) => rankValue(c) > rankValue(win));
      if (higher.length) return higher;
    }
    return same;
  }
  const trumps = trump ? hand.filter((c) => c.suit === trump) : [];
  if (trumps.length) {
    if (win.suit === trump) {
      const over = trumps.filter((c) => rankValue(c) > rankValue(win));
      if (over.length) return over;
    }
    return trumps;
  }
  return hand;
}

export function playCard(s: BatakState, seat: number, cardId: string): BatakState {
  if (s.phase !== 'play') throw new BatakError('not playing');
  if (seat !== s.turn) throw new BatakError('not your turn');
  const card = s.hands[seat].find((c) => c.id === cardId);
  if (!card) throw new BatakError('card not in hand');
  if (!legalCards(s, seat).some((c) => c.id === cardId)) throw new BatakError('illegal card');
  const hands = s.hands.map((h, i) => (i === seat ? h.filter((c) => c.id !== cardId) : h));
  const trick = [...s.trick, { seat, card }];
  const trumpBroken = s.trumpBroken || card.suit === s.trump;
  const played = [...s.played, card];
  let next: BatakState = { ...s, hands, trick, trumpBroken, played, moves: s.moves + 1, lastEvent: { type: 'play', seat, card } };
  if (trick.length < PLAYERS) return { ...next, turn: nextSeat(seat) };
  // El tamamlandi
  const w = trickWinner(trick, s.trump)!.seat;
  const tricks = s.tricks.map((n, i) => (i === w ? n + 1 : n));
  next = { ...next, trick: [], lastTrick: { cards: trick, winner: w }, tricks, turn: w, lastEvent: { type: 'trick', seat: w, card } };
  if (hands.every((h) => h.length === 0)) return endHand(next);
  return next;
}

function endHand(s: BatakState): BatakState {
  const bidder = s.bidder!;
  const made = s.tricks[bidder] >= s.bid;
  const deltas = s.tricks.map((n, i) => (i === bidder ? (made ? n : -s.bid) : n));
  const scores = s.scores.map((v, i) => v + deltas[i]);
  const lastHand: HandSummary = { bidder, bid: s.bid, trump: s.trump!, tricks: s.tricks, made, deltas };
  const over = s.handNo >= s.config.hands;
  let winner: number | null = null;
  if (over) winner = scores.reduce((b, v, i) => (v > scores[b] ? i : b), 0);
  return { ...s, scores, lastHand, phase: over ? 'gameOver' : 'handOver', winner };
}

export function nextHand(s: BatakState, rng: Rng): BatakState {
  if (s.phase !== 'handOver') throw new BatakError('hand not over');
  return deal({ ...s, dealer: nextSeat(s.dealer) }, rng);
}
