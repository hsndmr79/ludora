// 101 Okey kural motoru. Kurallar kullaniciyla birlikte kesinlestirildi (kaynak: pagat.com, okey.gg):
// - 21 tas, baslayana 22. Gosterge/okey/sahte okey Okey'deki gibi. 12-13-1 seri GECERSIZ.
// - Acma: perlerin toplami >= 101 ya da >= 5 cift. Ciftle acan sonra sadece cift koyar ve isler.
// - Yandan (soldakinin attigi) tas: ayni turda bir perde kullanilmali; hicbir sey koymadan geri konabilir.
//   Atilan okey yandan alinamaz.
// - Cezalar (+101): islenebilir tas atmak (bitis tasi haric), okey atmak, yerdeki okeyi gercek tasla
//   alinan perin sahibine.
// - El sonu: bitiren -101 (okey atarak / cifte / elden: x2, cift+okey / elden+okey: x4).
//   Hic acmayan +202 (ayni carpanla), acanlar elde kalan taslarin toplami (okey 101; ciftle acanlar x2).
// - Deste biterse: biri actiysa eller bitis bonusu olmadan sayilir, kimse acmadiysa puan yazilmaz.
// - El sayisini masa kuran secer; toplam puani en DUSUK olan kazanir. Esli oyunda bitirenin esi 0 alir.

import type { Rng } from '../cards';
import { isJoker, okeyOf, shuffled, valueOf, type OkeyValue, type Tile } from '../okey/tiles';
import { canAttach, isPair, penaltyValue, validateMeld } from './melds';

export interface Okey101Config {
  hands: number;
  teams: boolean;
  /** Yardimli masa: isler tas / per uyarilari ve cezali atma onayi (varsayilan acik). */
  assist?: boolean;
}

export const DEFAULT_101: Okey101Config = { hands: 5, teams: false, assist: true };

export type OpenKind = 'melds' | 'pairs';

export interface TableMeld {
  id: number;
  owner: number;
  kind: 'run' | 'group' | 'pair';
  tiles: Tile[];
  /** Bu perdeki okeyleri koyan oyuncu (okey alinirsa ceza ona yazilir). */
  jokerOwner: number;
}

export interface Event101 {
  type: 'draw' | 'take' | 'return' | 'open' | 'lay' | 'attach' | 'swap' | 'discard' | 'finish';
  seat: number;
  tile?: Tile;
  penalty?: number;
}

export interface Result101 {
  winner: number | null;
  okeyFinish: boolean;
  pairsFinish: boolean;
  elden: boolean;
  deltas: number[]; // bu elin puani (cezalar dahil)
  penalties: number[];
}

export interface Okey101State {
  config: Okey101Config;
  hands: Tile[][];
  pile: Tile[];
  discards: Tile[][];
  indicator: Tile;
  okey: OkeyValue;
  turn: number;
  phase: 'draw' | 'play' | 'handOver' | 'gameOver';
  dealer: number;
  handNo: number;
  table: TableMeld[];
  nextMeldId: number;
  opened: (OpenKind | null)[];
  /** Sira sahibi bu turda acti mi (elden bitme icin). */
  openedThisTurn: boolean;
  /** Bu turda yere tas koydu mu. */
  laidThisTurn: boolean;
  /** Yandan alinan ve bu turda kullanilmasi gereken tas. */
  mustUse: string | null;
  penalties: number[];
  scores: number[];
  history: number[][];
  lastEvent: Event101 | null;
  result: Result101 | null;
  /** Oyun sonunda kazanan koltuk (esli oyunda takimin bir koltugu). */
  winner: number | null;
}

export class Okey101Error extends Error {}

export const P = 4;
export const prevSeat = (s: number) => (s + P - 1) % P;
export const nextSeat = (s: number) => (s + 1) % P;

export function newGame(config: Okey101Config, rng: Rng, dealer = P - 1): Okey101State {
  const base = {
    config,
    hands: [],
    pile: [],
    discards: [],
    indicator: { id: 'x', color: 0, num: 1 },
    okey: { color: 0, num: 2 },
    turn: 0,
    phase: 'play',
    dealer,
    handNo: 0,
    table: [],
    nextMeldId: 1,
    opened: [],
    openedThisTurn: false,
    laidThisTurn: false,
    mustUse: null,
    penalties: [0, 0, 0, 0],
    scores: [0, 0, 0, 0],
    history: [],
    lastEvent: null,
    result: null,
    winner: null,
  } as Okey101State;
  return startHand(base, rng);
}

function startHand(prev: Okey101State, rng: Rng): Okey101State {
  const tiles = shuffled(rng);
  const gi = tiles.findIndex((t) => !t.fake);
  const indicator = tiles.splice(gi, 1)[0];
  const first = nextSeat(prev.dealer);
  const hands: Tile[][] = [[], [], [], []];
  for (let k = 0; k < P; k++) {
    const seat = (first + k) % P;
    hands[seat] = tiles.splice(0, seat === first ? 22 : 21);
  }
  return {
    ...prev,
    hands,
    pile: tiles,
    discards: [[], [], [], []],
    indicator,
    okey: okeyOf(indicator),
    turn: first,
    phase: 'play',
    handNo: prev.handNo + 1,
    table: [],
    nextMeldId: 1,
    opened: [null, null, null, null],
    openedThisTurn: false,
    laidThisTurn: false,
    mustUse: null,
    penalties: [0, 0, 0, 0],
    lastEvent: null,
    result: null,
  };
}

export function nextHand(s: Okey101State, rng: Rng): Okey101State {
  if (s.phase !== 'handOver') throw new Okey101Error('hand not over');
  return startHand({ ...s, dealer: nextSeat(s.dealer) }, rng);
}

function assertTurn(s: Okey101State, seat: number, phase: Okey101State['phase']) {
  if (s.turn !== seat) throw new Okey101Error('not your turn');
  if (s.phase !== phase) throw new Okey101Error(`not ${phase} phase`);
}

const takeTiles = (hand: Tile[], ids: string[]) => {
  const set = new Set(ids);
  const picked = ids.map((id) => hand.find((t) => t.id === id));
  if (picked.some((t) => !t) || set.size !== ids.length) throw new Okey101Error('tile not in hand');
  return { picked: picked as Tile[], rest: hand.filter((t) => !set.has(t.id)) };
};

// ---------------- Cekme ----------------

export function drawPile(s: Okey101State, seat: number): Okey101State {
  assertTurn(s, seat, 'draw');
  if (!s.pile.length) throw new Okey101Error('pile empty');
  const tile = s.pile[s.pile.length - 1];
  return {
    ...s,
    pile: s.pile.slice(0, -1),
    hands: s.hands.map((h, i) => (i === seat ? [...h, tile] : h)),
    phase: 'play',
    lastEvent: { type: 'draw', seat },
  };
}

export const discardTop = (s: Okey101State, seat: number): Tile | null => {
  const d = s.discards[prevSeat(seat)];
  return d.length ? d[d.length - 1] : null;
};

export function canTakeDiscard(s: Okey101State, seat: number): boolean {
  const top = discardTop(s, seat);
  return s.turn === seat && s.phase === 'draw' && !!top && !isJoker(top, s.okey);
}

export function takeDiscard(s: Okey101State, seat: number): Okey101State {
  if (!canTakeDiscard(s, seat)) throw new Okey101Error('cannot take discard');
  const prev = prevSeat(seat);
  const tile = s.discards[prev][s.discards[prev].length - 1];
  return {
    ...s,
    discards: s.discards.map((d, i) => (i === prev ? d.slice(0, -1) : d)),
    hands: s.hands.map((h, i) => (i === seat ? [...h, tile] : h)),
    phase: 'play',
    mustUse: tile.id,
    lastEvent: { type: 'take', seat, tile },
  };
}

/** Yandan alinan tasi (hicbir sey koymadan) geri koy. */
export function returnDiscard(s: Okey101State, seat: number): Okey101State {
  assertTurn(s, seat, 'play');
  if (!s.mustUse || s.laidThisTurn) throw new Okey101Error('cannot return');
  const tile = s.hands[seat].find((t) => t.id === s.mustUse)!;
  const prev = prevSeat(seat);
  return {
    ...s,
    hands: s.hands.map((h, i) => (i === seat ? h.filter((t) => t.id !== tile.id) : h)),
    discards: s.discards.map((d, i) => (i === prev ? [...d, tile] : d)),
    phase: 'draw',
    mustUse: null,
    lastEvent: { type: 'return', seat, tile },
  };
}

// ---------------- Acma / per koyma ----------------

export interface OpenCheck {
  ok: boolean;
  points: number;
  pairs: number;
  error?: 'invalidMeld' | 'notEnough' | 'invalidPair' | 'notEnoughPairs';
}

export function checkOpen(s: Okey101State, seat: number, groups: string[][], kind: OpenKind): OpenCheck {
  const hand = s.hands[seat];
  const byId = new Map(hand.map((t) => [t.id, t]));
  let points = 0;
  let pairs = 0;
  for (const g of groups) {
    const tiles = g.map((id) => byId.get(id));
    if (tiles.some((t) => !t)) return { ok: false, points, pairs, error: kind === 'melds' ? 'invalidMeld' : 'invalidPair' };
    if (kind === 'melds') {
      const m = validateMeld(tiles as Tile[], s.okey);
      if (!m) return { ok: false, points, pairs, error: 'invalidMeld' };
      points += m.points;
    } else {
      if (tiles.length !== 2 || !isPair(tiles[0]!, tiles[1]!, s.okey)) return { ok: false, points, pairs, error: 'invalidPair' };
      pairs++;
    }
  }
  if (kind === 'melds' && points < 101) return { ok: false, points, pairs, error: 'notEnough' };
  if (kind === 'pairs' && pairs < 5) return { ok: false, points, pairs, error: 'notEnoughPairs' };
  // Elde en az bir tas kalmali (her tur bir tas atilarak biter)
  const usedCount = groups.reduce((n, g) => n + g.length, 0);
  if (usedCount >= hand.length) return { ok: false, points, pairs, error: kind === 'melds' ? 'invalidMeld' : 'invalidPair' };
  return { ok: true, points, pairs };
}

export function open(s: Okey101State, seat: number, groups: string[][], kind: OpenKind): Okey101State {
  assertTurn(s, seat, 'play');
  if (s.opened[seat]) throw new Okey101Error('already opened');
  const c = checkOpen(s, seat, groups, kind);
  if (!c.ok) throw new Okey101Error(c.error ?? 'cannot open');
  let hand = s.hands[seat];
  const table = s.table.slice();
  let id = s.nextMeldId;
  let mustUse = s.mustUse;
  for (const g of groups) {
    const r = takeTiles(hand, g);
    hand = r.rest;
    if (mustUse && g.includes(mustUse)) mustUse = null;
    const m = kind === 'melds' ? validateMeld(r.picked, s.okey)! : null;
    table.push({ id: id++, owner: seat, kind: kind === 'pairs' ? 'pair' : m!.kind, tiles: r.picked, jokerOwner: seat });
  }
  const opened = s.opened.slice();
  opened[seat] = kind;
  return {
    ...s,
    hands: s.hands.map((h, i) => (i === seat ? hand : h)),
    table,
    nextMeldId: id,
    opened,
    openedThisTurn: true,
    laidThisTurn: true,
    mustUse,
    lastEvent: { type: 'open', seat },
  };
}

/** Acmis oyuncu yeni per (ciftle acan: yeni cift) koyar. */
export function layMeld(s: Okey101State, seat: number, ids: string[]): Okey101State {
  assertTurn(s, seat, 'play');
  const kind = s.opened[seat];
  if (!kind) throw new Okey101Error('not opened');
  const { picked, rest } = takeTiles(s.hands[seat], ids);
  if (rest.length === 0) throw new Okey101Error('must keep a tile to discard');
  let meldKind: TableMeld['kind'];
  if (kind === 'pairs') {
    if (picked.length !== 2 || !isPair(picked[0], picked[1], s.okey)) throw new Okey101Error('invalid pair');
    meldKind = 'pair';
  } else {
    const m = validateMeld(picked, s.okey);
    if (!m) throw new Okey101Error('invalid meld');
    meldKind = m.kind;
  }
  return {
    ...s,
    hands: s.hands.map((h, i) => (i === seat ? rest : h)),
    table: [...s.table, { id: s.nextMeldId, owner: seat, kind: meldKind, tiles: picked, jokerOwner: seat }],
    nextMeldId: s.nextMeldId + 1,
    laidThisTurn: true,
    mustUse: s.mustUse && ids.includes(s.mustUse) ? null : s.mustUse,
    lastEvent: { type: 'lay', seat },
  };
}

/** Istakada dizili birden cok peri (ciftle acan: cifti) tek hamlede masaya koyar. */
export function layMelds(s: Okey101State, seat: number, groups: string[][]): Okey101State {
  if (!groups.length) throw new Okey101Error('nothing to lay');
  const total = groups.reduce((n, g) => n + g.length, 0);
  if (total >= s.hands[seat].length) throw new Okey101Error('must keep a tile to discard');
  return groups.reduce((acc, g) => layMeld(acc, seat, g), s);
}

/** Acmis oyuncu yerdeki bir seri/gruba tas isler. */
export function attach(s: Okey101State, seat: number, tileId: string, meldId: number): Okey101State {
  assertTurn(s, seat, 'play');
  if (!s.opened[seat]) throw new Okey101Error('not opened');
  const meld = s.table.find((m) => m.id === meldId);
  if (!meld || meld.kind === 'pair') throw new Okey101Error('bad meld');
  const tile = s.hands[seat].find((t) => t.id === tileId);
  if (!tile) throw new Okey101Error('tile not in hand');
  if (s.hands[seat].length <= 1) throw new Okey101Error('must keep a tile to discard');
  const where = canAttach(meld.tiles, tile, s.okey);
  if (!where) throw new Okey101Error('cannot attach');
  const tiles = where === 'end' ? [...meld.tiles, tile] : [tile, ...meld.tiles];
  return {
    ...s,
    hands: s.hands.map((h, i) => (i === seat ? h.filter((t) => t.id !== tileId) : h)),
    table: s.table.map((m) => (m.id === meldId ? { ...m, tiles, jokerOwner: isJoker(tile, s.okey) ? seat : m.jokerOwner } : m)),
    laidThisTurn: true,
    mustUse: s.mustUse === tileId ? null : s.mustUse,
    lastEvent: { type: 'attach', seat, tile },
  };
}

/** Yerdeki okeyi, temsil ettigi gercek tasi koyarak alir. Okeyi koyana +101. */
export function canSwapOkey(s: Okey101State, seat: number, tileId: string, meldId: number): boolean {
  if (s.turn !== seat || s.phase !== 'play' || !s.opened[seat]) return false;
  const meld = s.table.find((m) => m.id === meldId);
  const tile = s.hands[seat].find((t) => t.id === tileId);
  if (!meld || !tile || meld.kind === 'pair' || isJoker(tile, s.okey)) return false;
  if (meld.kind === 'group' && meld.tiles.length < 4) return false;
  const v = validateMeld(meld.tiles, s.okey);
  const tv = valueOf(tile, s.okey);
  if (!v || !tv) return false;
  return meld.tiles.some((t, i) => isJoker(t, s.okey) && v.values[i].color === tv.color && v.values[i].num === tv.num);
}

export function swapOkey(s: Okey101State, seat: number, tileId: string, meldId: number): Okey101State {
  if (!canSwapOkey(s, seat, tileId, meldId)) throw new Okey101Error('cannot swap');
  const meld = s.table.find((m) => m.id === meldId)!;
  const tile = s.hands[seat].find((t) => t.id === tileId)!;
  const v = validateMeld(meld.tiles, s.okey)!;
  const tv = valueOf(tile, s.okey)!;
  const idx = meld.tiles.findIndex((t, i) => isJoker(t, s.okey) && v.values[i].color === tv.color && v.values[i].num === tv.num);
  const joker = meld.tiles[idx];
  const tiles = meld.tiles.slice();
  tiles[idx] = tile;
  const penalties = s.penalties.slice();
  penalties[meld.jokerOwner] += 101;
  return {
    ...s,
    hands: s.hands.map((h, i) => (i === seat ? [...h.filter((t) => t.id !== tileId), joker] : h)),
    table: s.table.map((m) => (m.id === meldId ? { ...m, tiles } : m)),
    penalties,
    laidThisTurn: true,
    lastEvent: { type: 'swap', seat, tile: joker, penalty: 101 },
  };
}

// ---------------- Atma / bitis ----------------

/** Bu tas yerdeki bir seri/gruba islenebilir mi? */
export function isAttachable(s: Okey101State, tile: Tile): boolean {
  return s.table.some((m) => m.kind !== 'pair' && canAttach(m.tiles, tile, s.okey) !== null);
}

/** Atilirsa ceza var mi? (bitis tasi haric) */
export function discardPenalty(s: Okey101State, seat: number, tileId: string): number {
  const hand = s.hands[seat];
  const tile = hand.find((t) => t.id === tileId);
  if (!tile) return 0;
  if (hand.length === 1) return 0; // bitis tasi
  if (isJoker(tile, s.okey)) return 101;
  if (isAttachable(s, tile)) return 101;
  return 0;
}

export function discard(s: Okey101State, seat: number, tileId: string): Okey101State {
  assertTurn(s, seat, 'play');
  if (s.mustUse) throw new Okey101Error('must use taken tile');
  const hand = s.hands[seat];
  const tile = hand.find((t) => t.id === tileId);
  if (!tile) throw new Okey101Error('tile not in hand');
  const pen = discardPenalty(s, seat, tileId);
  const penalties = s.penalties.slice();
  penalties[seat] += pen;
  const rest = hand.filter((t) => t.id !== tileId);
  let next: Okey101State = {
    ...s,
    hands: s.hands.map((h, i) => (i === seat ? rest : h)),
    discards: s.discards.map((d, i) => (i === seat ? [...d, tile] : d)),
    penalties,
    lastEvent: { type: rest.length === 0 ? 'finish' : 'discard', seat, tile, penalty: pen || undefined },
  };
  if (rest.length === 0) return endHand(next, seat, isJoker(tile, s.okey));
  next = { ...next, turn: nextSeat(seat), phase: 'draw', openedThisTurn: false, laidThisTurn: false, mustUse: null };
  if (next.pile.length === 0) return endHand(next, null, false);
  return next;
}

export const partnerOf = (seat: number) => (seat + 2) % P;

function leftoverScore(s: Okey101State, seat: number): number {
  const hand = s.hands[seat];
  let sum = 0;
  let jokers = 0;
  for (const t of hand) {
    if (isJoker(t, s.okey)) jokers++;
    else sum += penaltyValue(t, s.okey);
  }
  if (s.opened[seat] === 'pairs') sum *= 2;
  return sum + jokers * 101;
}

function endHand(s: Okey101State, winner: number | null, okeyFinish: boolean): Okey101State {
  const deltas = [0, 0, 0, 0];
  let pairsFinish = false;
  let elden = false;
  if (winner !== null) {
    pairsFinish = s.opened[winner] === 'pairs';
    elden = s.openedThisTurn && s.turn === winner;
    const mult = (okeyFinish ? 2 : 1) * (pairsFinish || elden ? 2 : 1);
    for (let i = 0; i < P; i++) {
      if (i === winner) deltas[i] = -101 * mult;
      else if (s.config.teams && i === partnerOf(winner)) deltas[i] = 0;
      else if (!s.opened[i]) deltas[i] = 202 * mult;
      else deltas[i] = leftoverScore(s, i);
    }
  } else if (s.opened.some(Boolean)) {
    for (let i = 0; i < P; i++) deltas[i] = s.opened[i] ? leftoverScore(s, i) : 202;
  }
  const total = deltas.map((d, i) => d + s.penalties[i]);
  const scores = s.scores.map((v, i) => v + total[i]);
  const history = [...s.history, total];
  const over = s.handNo >= s.config.hands;
  let winnerSeat: number | null = null;
  if (over) {
    if (s.config.teams) {
      const t0 = scores[0] + scores[2];
      const t1 = scores[1] + scores[3];
      winnerSeat = t0 <= t1 ? 0 : 1;
    } else {
      const min = Math.min(...scores);
      winnerSeat = scores.indexOf(min);
    }
  }
  return {
    ...s,
    scores,
    history,
    phase: over ? 'gameOver' : 'handOver',
    result: { winner, okeyFinish, pairsFinish, elden, deltas: total, penalties: s.penalties.slice() },
    winner: winnerSeat,
  };
}
