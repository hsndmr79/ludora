// Okey ve Canak Okey kural motoru - saf fonksiyonlar (ileride sunucuda da kullanilacak).
//
// - 4 oyuncu. Dagitan oyuncunun saginda oturan (siradaki) 15, digerleri 14 tas alir.
// - Sira sagdaki oyuncuya gecer (koltuk 0 -> 1 -> 2 -> 3). Her oyuncu ortadan ya da solundaki
//   oyuncunun son attigi tasi ceker, sonra bir tas atar.
// - Elini 14 tasla perlere (seri/grup) ya da 7 cifte tamamlayan oyuncu son tasini atarak biter.
// - Puan (klasik): herkes 20 puanla baslar. Normal bitis: digerleri -2. Okey atarak bitis: -4.
//   Cifte bitis: -4. Cifte + okey atarak: -8. Gosterge gosteren: digerleri -1.
//   Puani 0 veya altina dusen olunca oyun biter; en yuksek puanli kazanir.
// - Canak Okey: oyun (puani 0'a dusen olunca) biter, en cok cipi olan kazanir.
// - Canak Okey: her el basinda herkes canaga pay koyar. Okey atarak ya da cifte giderek biten
//   canagi kirar (tamamini alir); gostergeyi gosteren canagin yarisini alir.
//   Normal bitiste (ya da deste bitince) canak devreder ve carpan bir artar (en fazla x5).
//   Canagi kiran, carpan kadar ek payi her rakipten alir: rakip basi pay x (carpan - 1).
//   Cift + okey ile bitiste her rakip bir pay daha oder. Okeyi (bitis disinda) yere atan canaga
//   bir pay ceza koyar. Renk okey: biten el tamamen gosterge renginde ise kazanc iki katidir.
// - Orta deste biterse el berabere biter.

import type { Rng } from '../cards';
import { handComplete, isJoker, okeyOf, shuffled, type OkeyValue, type Tile } from './tiles';

export type OkeyMode = 'classic' | 'canak';

export interface OkeyConfig {
  mode: OkeyMode;
  startPoints: number;
  /** Canak: el basinda her oyuncunun canaga koydugu cip. */
  potShare: number;
  /** Pratik masasinda oyuncularin baslangic cipi (sadece canak modunda gosterilir). */
  startChips: number;
  /** Oynanacak el sayisi (0 / yok: biri puansiz kalana kadar). */
  hands?: number;
}

export const DEFAULT_OKEY: OkeyConfig = { mode: 'classic', startPoints: 20, potShare: 100, startChips: 5000, hands: 5 };

export type FinishKind = 'normal' | 'okey' | 'pairs' | 'pairsOkey';

export interface HandResult {
  winner: number | null; // null = berabere (deste bitti)
  kind: FinishKind | 'draw';
  pointDeltas: number[];
  potWon: number;
  /** Canak: bu elde gecerli olan carpan. */
  mult?: number;
  /** Canak: kazananin rakiplerden aldigi toplam ek cip. */
  bonus?: number;
  /** Renk okey: el gosterge renginde bitti. */
  renk?: boolean;
  /** Canak: el sonunda her koltugun cip degisimi (pay ve cezalar haric). */
  chipDeltas?: number[];
}

export interface OkeyEvent {
  type: 'draw' | 'discard' | 'finish' | 'show';
  seat: number;
  from?: 'pile' | 'discard';
  tile?: Tile;
  /** Canak: okeyi yere attigi icin canaga ceza koydu. */
  penalty?: number;
}

export interface OkeyState {
  config: OkeyConfig;
  hands: Tile[][];
  pile: Tile[]; // orta deste (son eleman ustte)
  discards: Tile[][]; // her oyuncunun attigi taslar (son eleman ustte)
  indicator: Tile;
  okey: OkeyValue;
  turn: number;
  phase: 'draw' | 'discard' | 'handOver' | 'gameOver';
  dealer: number;
  handNo: number;
  points: number[];
  chips: number[];
  pot: number;
  /** Canak carpani (x1..x5); eski kayitlarda yoksa 1 sayilir. */
  potMult?: number;
  /** Bu elde ilk tasini atmis mi (gosterge sadece ilk turda gosterilebilir). */
  played: boolean[];
  shown: boolean[];
  lastEvent: OkeyEvent | null;
  result: HandResult | null;
  winner: number | null;
}

export class OkeyError extends Error {}

export const PLAYERS = 4;
export const MAX_POT_MULT = 5;
export const potMultOf = (s: Pick<OkeyState, 'potMult'>) => s.potMult ?? 1;

/** Renk okey: biten 14 tasin (okeyler haric) hepsi gosterge renginde mi. */
export function isRenk(hand: Tile[], s: Pick<OkeyState, 'okey' | 'indicator'>): boolean {
  return hand.every((t) => isJoker(t, s.okey) || (t.fake ? s.okey.color : t.color) === s.indicator.color);
}
export const prevSeat = (s: number) => (s + PLAYERS - 1) % PLAYERS;
export const nextSeat = (s: number) => (s + 1) % PLAYERS;

export function newGame(config: OkeyConfig, rng: Rng, dealer = PLAYERS - 1): OkeyState {
  const base: OkeyState = {
    config,
    hands: [],
    pile: [],
    discards: [],
    indicator: { id: 'x', color: 0, num: 1 },
    okey: { color: 0, num: 2 },
    turn: 0,
    phase: 'discard',
    dealer,
    handNo: 0,
    points: Array(PLAYERS).fill(config.startPoints),
    chips: Array(PLAYERS).fill(config.startChips),
    pot: 0,
    potMult: 1,
    played: [],
    shown: [],
    lastEvent: null,
    result: null,
    winner: null,
  };
  return startHand(base, rng);
}

function startHand(prev: OkeyState, rng: Rng): OkeyState {
  const tiles = shuffled(rng);
  // Gosterge: sahte okey olmayan ilk tas
  const gi = tiles.findIndex((t) => !t.fake);
  const indicator = tiles.splice(gi, 1)[0];
  const okey = okeyOf(indicator);
  const first = nextSeat(prev.dealer);
  const hands: Tile[][] = Array.from({ length: PLAYERS }, () => []);
  for (let s = 0; s < PLAYERS; s++) {
    const seat = (first + s) % PLAYERS;
    hands[seat] = tiles.splice(0, seat === first ? 15 : 14);
  }
  let chips = prev.chips;
  let pot = prev.pot;
  if (prev.config.mode === 'canak') {
    chips = chips.map((c) => c - prev.config.potShare);
    pot += prev.config.potShare * PLAYERS;
  }
  return {
    ...prev,
    hands,
    pile: tiles,
    discards: Array.from({ length: PLAYERS }, () => []),
    indicator,
    okey,
    turn: first,
    phase: 'discard', // ilk oyuncu 15 tasla baslar, once atar
    handNo: prev.handNo + 1,
    chips,
    pot,
    played: Array(PLAYERS).fill(false),
    shown: Array(PLAYERS).fill(false),
    lastEvent: null,
    result: null,
  };
}

export function nextHand(state: OkeyState, rng: Rng): OkeyState {
  if (state.phase !== 'handOver') throw new OkeyError('hand is not over');
  return startHand({ ...state, dealer: nextSeat(state.dealer) }, rng);
}

/** Oyuncu ilk turunda, gosterge tasinin aynisi elindeyse gosterebilir. */
export function canShowIndicator(s: OkeyState, seat: number): boolean {
  if (s.phase === 'handOver' || s.phase === 'gameOver') return false;
  if (s.played[seat] || s.shown[seat]) return false;
  return s.hands[seat].some((t) => !t.fake && t.color === s.indicator.color && t.num === s.indicator.num);
}

export function showIndicator(s: OkeyState, seat: number): OkeyState {
  if (!canShowIndicator(s, seat)) throw new OkeyError('cannot show indicator');
  const shown = s.shown.slice();
  shown[seat] = true;
  let points = s.points;
  let chips = s.chips;
  let pot = s.pot;
  if (s.config.mode === 'classic') {
    points = points.map((p, i) => (i === seat ? p : p - 1));
  } else {
    const half = Math.floor(pot / 2);
    chips = chips.map((c, i) => (i === seat ? c + half : c));
    pot -= half;
  }
  return { ...s, shown, points, chips, pot, lastEvent: { type: 'show', seat } };
}

export function draw(s: OkeyState, seat: number, from: 'pile' | 'discard'): OkeyState {
  if (s.phase !== 'draw') throw new OkeyError('not draw phase');
  if (seat !== s.turn) throw new OkeyError('not your turn');
  let pile = s.pile;
  const discards = s.discards.map((d) => d.slice());
  let tile: Tile | undefined;
  if (from === 'pile') {
    if (!pile.length) throw new OkeyError('pile empty');
    pile = pile.slice(0, -1);
    tile = s.pile[s.pile.length - 1];
  } else {
    tile = discards[prevSeat(seat)].pop();
    if (!tile) throw new OkeyError('no discard');
  }
  const hands = s.hands.map((h, i) => (i === seat ? [...h, tile!] : h));
  return { ...s, hands, pile, discards, phase: 'discard', lastEvent: { type: 'draw', seat, from, tile } };
}

/** Oyuncunun soldaki oyuncunun attigi en ustteki tas (cekilebilir). */
export const takeableDiscard = (s: OkeyState, seat: number): Tile | null => {
  const d = s.discards[prevSeat(seat)];
  return d.length ? d[d.length - 1] : null;
};

export function discard(s: OkeyState, seat: number, tileId: string): OkeyState {
  if (s.phase !== 'discard') throw new OkeyError('not discard phase');
  if (seat !== s.turn) throw new OkeyError('not your turn');
  const hand = s.hands[seat];
  const tile = hand.find((t) => t.id === tileId);
  if (!tile) throw new OkeyError('tile not in hand');
  const hands = s.hands.map((h, i) => (i === seat ? h.filter((t) => t.id !== tileId) : h));
  const discards = s.discards.map((d, i) => (i === seat ? [...d, tile] : d));
  const played = s.played.slice();
  played[seat] = true;
  let chips = s.chips;
  let pot = s.pot;
  let penalty: number | undefined;
  if (s.config.mode === 'canak' && isJoker(tile, s.okey)) {
    penalty = s.config.potShare;
    chips = chips.map((c, i) => (i === seat ? c - penalty! : c));
    pot += penalty;
  }
  let next: OkeyState = { ...s, hands, discards, played, chips, pot, turn: nextSeat(seat), phase: 'draw', lastEvent: { type: 'discard', seat, tile, ...(penalty ? { penalty } : {}) } };
  // Orta deste bittiyse ve siradaki oyuncu soldan almak istemiyorsa el berabere biter:
  // basitlik icin: deste bittiginde el sona erer.
  if (next.pile.length === 0) next = endHand(next, null, 'draw');
  return next;
}

/** Bu tas atilirsa el biter mi? Bitis turunu dondurur. */
export function finishKindIf(s: OkeyState, seat: number, tileId: string): FinishKind | null {
  const hand = s.hands[seat];
  if (hand.length !== 15) return null;
  const tile = hand.find((t) => t.id === tileId);
  if (!tile) return null;
  const rest = hand.filter((t) => t.id !== tileId);
  const c = handComplete(rest, s.okey);
  if (!c) return null;
  const okeyDiscard = isJoker(tile, s.okey);
  if (c === 'pairs') return okeyDiscard ? 'pairsOkey' : 'pairs';
  return okeyDiscard ? 'okey' : 'normal';
}

export function finish(s: OkeyState, seat: number, tileId: string): OkeyState {
  if (s.phase !== 'discard') throw new OkeyError('not discard phase');
  if (seat !== s.turn) throw new OkeyError('not your turn');
  const kind = finishKindIf(s, seat, tileId);
  if (!kind) throw new OkeyError('hand not complete');
  const tile = s.hands[seat].find((t) => t.id === tileId)!;
  const hands = s.hands.map((h, i) => (i === seat ? h.filter((t) => t.id !== tileId) : h));
  return endHand({ ...s, hands, lastEvent: { type: 'finish', seat, tile } }, seat, kind);
}

const PENALTY: Record<FinishKind, number> = { normal: 2, okey: 4, pairs: 4, pairsOkey: 8 };

function endHand(s: OkeyState, winner: number | null, kind: FinishKind | 'draw'): OkeyState {
  let pointDeltas = Array(PLAYERS).fill(0);
  let potWon = 0;
  let chips = s.chips;
  let pot = s.pot;
  let potMult = potMultOf(s);
  const extra: Pick<HandResult, 'mult' | 'bonus' | 'renk' | 'chipDeltas'> = {};
  if (winner !== null && kind !== 'draw') {
    pointDeltas = pointDeltas.map((_, i) => (i === winner ? 0 : -PENALTY[kind]));
    if (s.config.mode === 'canak') {
      const renk = isRenk(s.hands[winner], s);
      if (renk) pointDeltas = pointDeltas.map((d) => d * 2);
      const share = s.config.potShare;
      const mult = potMult;
      const chipDeltas = Array(PLAYERS).fill(0);
      if (kind !== 'normal') {
        // Canak kirildi
        potWon = pot;
        let perOpp = share * (mult - 1) + (kind === 'pairsOkey' ? share : 0);
        // Renk okey: toplam kazanc iki katina cikar (fark rakiplerden esit alinir)
        if (renk) perOpp = perOpp * 2 + Math.ceil(pot / (PLAYERS - 1));
        for (let i = 0; i < PLAYERS; i++) chipDeltas[i] = i === winner ? pot + perOpp * (PLAYERS - 1) : -perOpp;
        extra.bonus = perOpp * (PLAYERS - 1);
        pot = 0;
        potMult = 1;
      } else {
        potMult = Math.min(MAX_POT_MULT, potMult + 1);
      }
      chips = chips.map((c, i) => c + chipDeltas[i]);
      Object.assign(extra, { mult, renk, chipDeltas });
    }
  } else if (s.config.mode === 'canak') {
    extra.mult = potMult;
    potMult = Math.min(MAX_POT_MULT, potMult + 1);
  }
  const points = s.points.map((p, i) => p + pointDeltas[i]);
  const over = points.some((p) => p <= 0) || (!!s.config.hands && s.handNo >= s.config.hands);
  let gameWinner: number | null = null;
  if (over) {
    if (s.config.mode === 'canak') {
      // Canak Okey: oyun bitince en cok cipi olan kazanir (esitlikte puani yuksek olan)
      gameWinner = chips.reduce((b, c, i) => (c > chips[b] || (c === chips[b] && points[i] > points[b]) ? i : b), 0);
    } else {
      const max = Math.max(...points);
      gameWinner = points.indexOf(max);
    }
  }
  return {
    ...s,
    points,
    chips,
    pot,
    potMult,
    phase: over ? 'gameOver' : 'handOver',
    result: { winner, kind, pointDeltas, potWon, ...extra },
    winner: gameWinner,
  };
}
