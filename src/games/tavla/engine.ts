// Tavla kural motoru - saf fonksiyonlar (ileride sunucuda da ayni kod kullanilacak).
//
// Gosterim: board[0..23] = haneler. Pozitif sayi = Oyuncu 0'in pulu, negatif = Oyuncu 1'in pulu.
// Oyuncu 0: 23 -> 0 yonunde ilerler, evi 0..5, bar'dan 24-zar hanesine girer, 0'in altina toplar.
// Oyuncu 1: 0 -> 23 yonunde ilerler, evi 18..23, bar'dan zar-1 hanesine girer, 23'un ustune toplar.
//
// Kurallar: 15'er pul, iki zar; cift gelirse dort hamle. Kirilan pul bara gider ve once oradan
// girmek zorundadir. Butun pullar evdeyken toplanir. Zarlar mumkun oldugunca cok kullanilmalidir;
// sadece biri oynanabiliyorsa ve ikisi de tek basina oynanabiliyorsa buyuk olan oynanir.
// Rakip hic pul toplamadan bitirmek MARS'tir: 2 sayi. Mac, secilen sayiya (3/5/7) ulasan tarafin.

import type { Rng } from '../cards';

export type Player = 0 | 1;
export type From = number | 'bar';
export type To = number | 'off';

export interface Move {
  from: From;
  to: To;
  die: number;
  hit?: boolean;
}

export interface TavlaConfig {
  /** Mac kac puana: 1 / 3 / 5 / 9 / 13. */
  matchLength: number;
}

export interface GameResult {
  winner: Player;
  points: 1 | 2;
  mars: boolean;
}

export interface TavlaState {
  config: TavlaConfig;
  board: number[];
  bar: [number, number];
  off: [number, number];
  turn: Player;
  /** Bu turda oynanacak kalan zarlar. */
  dice: number[];
  /** Bu turda atilan zarlar (gosterim icin). */
  rolled: number[];
  phase: 'rolling' | 'moving' | 'gameOver' | 'matchOver';
  score: [number, number];
  gameNo: number;
  /** Acilis zarlari: [Oyuncu0, Oyuncu1]. Buyuk atan baslar ve iki zari oynar. */
  opening: [number, number] | null;
  movesThisTurn: Move[];
  /** Son turda oynanabilecek hamle yoksa: o oyuncu. */
  passed: Player | null;
  lastResult: GameResult | null;
  matchWinner: Player | null;
  /** Kacinci zar atisi (ekran zari sadece bu artinca atar; eski kayitlarda yok). */
  rollNo?: number;
}

export class TavlaError extends Error {}

export const CHECKERS = 15;
export const other = (p: Player): Player => (p === 0 ? 1 : 0);

export function initialBoard(): number[] {
  const b = Array(24).fill(0);
  // Oyuncu 0 (24,13,8,6 numarali haneler)
  b[23] = 2;
  b[12] = 5;
  b[7] = 3;
  b[5] = 5;
  // Oyuncu 1 (ayna)
  b[0] = -2;
  b[11] = -5;
  b[16] = -3;
  b[18] = -5;
  return b;
}

const own = (b: number[], i: number, p: Player) => (p === 0 ? b[i] > 0 : b[i] < 0);
const count = (b: number[], i: number, p: Player) => (p === 0 ? Math.max(0, b[i]) : Math.max(0, -b[i]));
const oppCount = (b: number[], i: number, p: Player) => count(b, i, other(p));

export const rollDie = (rng: Rng) => 1 + Math.floor(rng() * 6);

export function newMatch(config: TavlaConfig, rng: Rng): TavlaState {
  const base: TavlaState = {
    config,
    board: initialBoard(),
    bar: [0, 0],
    off: [0, 0],
    turn: 0,
    dice: [],
    rolled: [],
    phase: 'moving',
    score: [0, 0],
    gameNo: 0,
    opening: null,
    movesThisTurn: [],
    passed: null,
    lastResult: null,
    matchWinner: null,
  };
  return startGame(base, rng);
}

/** Yeni oyun: tahta dizilir, acilis zarlari atilir; buyuk atan iki zari oynar. */
function startGame(prev: TavlaState, rng: Rng): TavlaState {
  let a = rollDie(rng);
  let b = rollDie(rng);
  while (a === b) {
    a = rollDie(rng);
    b = rollDie(rng);
  }
  const turn: Player = a > b ? 0 : 1;
  const s: TavlaState = {
    ...prev,
    board: initialBoard(),
    bar: [0, 0],
    off: [0, 0],
    turn,
    dice: [a, b],
    rolled: [a, b],
    phase: 'moving',
    gameNo: prev.gameNo + 1,
    opening: [a, b],
    rollNo: (prev.rollNo ?? 0) + 1,
    movesThisTurn: [],
    passed: null,
    lastResult: null,
  };
  return s; // acilista her zaman oynanabilir hamle vardir
}

export function nextGame(state: TavlaState, rng: Rng): TavlaState {
  if (state.phase !== 'gameOver') throw new TavlaError('game is not over');
  return startGame(state, rng);
}

/** Sira kimdeyse zarlari atar. Oynanacak hamle yoksa sira otomatik gecer. */
export function roll(state: TavlaState, rng: Rng, forced?: [number, number]): TavlaState {
  if (state.phase !== 'rolling') throw new TavlaError('not rolling phase');
  const [a, b] = forced ?? [rollDie(rng), rollDie(rng)];
  const dice = a === b ? [a, a, a, a] : [a, b];
  const s: TavlaState = { ...state, dice, rolled: [a, b], phase: 'moving', movesThisTurn: [], passed: null, opening: null, rollNo: (state.rollNo ?? 0) + 1 };
  if (legalMoves(s).length === 0) return endTurn({ ...s, passed: s.turn });
  return s;
}

function allHome(s: TavlaState, p: Player): boolean {
  if (s.bar[p] > 0) return false;
  for (let i = 0; i < 24; i++) {
    if (!own(s.board, i, p)) continue;
    if (p === 0 && i > 5) return false;
    if (p === 1 && i < 18) return false;
  }
  return true;
}

/** Tek bir zar icin oynanabilecek tek hamleler. */
function singleMoves(s: TavlaState, die: number): Move[] {
  const p = s.turn;
  const b = s.board;
  const res: Move[] = [];
  if (s.bar[p] > 0) {
    const to = p === 0 ? 24 - die : die - 1;
    if (oppCount(b, to, p) < 2) res.push({ from: 'bar', to, die, hit: oppCount(b, to, p) === 1 });
    return res;
  }
  const home = allHome(s, p);
  for (let i = 0; i < 24; i++) {
    if (!own(b, i, p)) continue;
    const t = p === 0 ? i - die : i + die;
    if (t >= 0 && t <= 23) {
      if (oppCount(b, t, p) < 2) res.push({ from: i, to: t, die, hit: oppCount(b, t, p) === 1 });
      continue;
    }
    if (!home) continue;
    const exact = p === 0 ? t === -1 : t === 24;
    if (exact) {
      res.push({ from: i, to: 'off', die });
      continue;
    }
    // Buyuk zarla toplama: daha geride pul yoksa
    let furthest = true;
    if (p === 0) {
      for (let j = i + 1; j <= 5; j++) if (own(b, j, p)) furthest = false;
    } else {
      for (let j = 18; j < i; j++) if (own(b, j, p)) furthest = false;
    }
    if (furthest) res.push({ from: i, to: 'off', die });
  }
  return res;
}

/** Hamleyi uygular (dogrulama yapmaz). Zarlardan biri dusulur. */
export function applyRaw(s: TavlaState, m: Move): TavlaState {
  const p = s.turn;
  const sign = p === 0 ? 1 : -1;
  const board = s.board.slice();
  const bar: [number, number] = [s.bar[0], s.bar[1]];
  const off: [number, number] = [s.off[0], s.off[1]];
  if (m.from === 'bar') bar[p]--;
  else board[m.from] -= sign;
  let hit = false;
  if (m.to === 'off') off[p]++;
  else {
    if (oppCount(board, m.to, p) === 1) {
      board[m.to] = 0;
      bar[other(p)]++;
      hit = true;
    }
    board[m.to] += sign;
  }
  const dice = s.dice.slice();
  dice.splice(dice.indexOf(m.die), 1);
  return { ...s, board, bar, off, dice, movesThisTurn: [...s.movesThisTurn, { ...m, hit }] };
}

// ---- Yasal hamle hesabi -------------------------------------------------
// Ayni pozisyona farkli siralarla varilabildigi icin (ozellikle cift zarda) hesaplar
// pozisyon anahtariyla onbellege alinir.

const posKey = (s: TavlaState) =>
  `${s.turn}|${s.board.join(',')}|${s.bar.join(',')}|${s.off.join(',')}|${s.dice.slice().sort().join('')}`;

/** Bu pozisyondan kalan zarlarla en fazla kac zar daha oynanabilir? (Oyunu bitirmek = hepsi) */
function maxRemain(s: TavlaState, memo: Map<string, number>): number {
  if (s.dice.length === 0) return 0;
  const k = posKey(s);
  const known = memo.get(k);
  if (known !== undefined) return known;
  let best = 0;
  outer: for (const d of new Set(s.dice)) {
    for (const m of singleMoves(s, d)) {
      const next = applyRaw(s, m);
      const len = next.off[s.turn] === CHECKERS ? s.dice.length : 1 + maxRemain(next, memo);
      if (len > best) best = len;
      if (best === s.dice.length) break outer;
    }
  }
  memo.set(k, best);
  return best;
}

const sameMove = (a: Move, b: Move) => a.from === b.from && a.to === b.to && a.die === b.die;
const legalCache = new WeakMap<TavlaState, Move[]>();

/** Su an oynanabilecek (kurallara uygun) tek hamleler. */
export function legalMoves(s: TavlaState): Move[] {
  if (s.phase !== 'moving' || s.dice.length === 0) return [];
  const cached = legalCache.get(s);
  if (cached) return cached;
  const memo = new Map<string, number>();
  const scored: { m: Move; len: number }[] = [];
  for (const d of new Set(s.dice)) {
    for (const m of singleMoves(s, d)) {
      const next = applyRaw(s, m);
      const len = next.off[s.turn] === CHECKERS ? s.dice.length : 1 + maxRemain(next, memo);
      scored.push({ m, len });
    }
  }
  let res: Move[] = [];
  if (scored.length) {
    const max = Math.max(...scored.map((x) => x.len));
    res = scored.filter((x) => x.len === max).map((x) => x.m);
    // Sadece tek zar oynanabiliyorsa ve zarlar farkliysa buyuk olan oynanmali
    if (max === 1 && s.dice.length === 2 && s.dice[0] !== s.dice[1]) {
      const big = Math.max(...s.dice);
      if (res.some((m) => m.die === big)) res = res.filter((m) => m.die === big);
    }
    const uniq: Move[] = [];
    for (const m of res) if (!uniq.some((u) => sameMove(u, m))) uniq.push(m);
    res = uniq;
  }
  legalCache.set(s, res);
  return res;
}

/** Botlar icin: bu turun sonunda varilabilecek farkli pozisyonlar ve oraya goturen hamleler. */
export function finalPositions(s: TavlaState): { seq: Move[]; state: TavlaState }[] {
  const out: { seq: Move[]; state: TavlaState }[] = [];
  const seen = new Set<string>();
  const rec = (st: TavlaState, seq: Move[]) => {
    const moves = st.off[st.turn] === CHECKERS ? [] : legalMoves(st);
    if (moves.length === 0) {
      if (seq.length) out.push({ seq, state: st });
      return;
    }
    for (const m of moves) {
      const next = applyRaw(st, m);
      const k = posKey(next);
      if (seen.has(k)) continue;
      seen.add(k);
      rec(next, [...seq, m]);
    }
  };
  rec(s, []);
  return out;
}

export function move(state: TavlaState, m: Move): TavlaState {
  if (state.phase !== 'moving') throw new TavlaError('not moving phase');
  const legal = legalMoves(state).find((x) => sameMove(x, m));
  if (!legal) throw new TavlaError('illegal move');
  let s = applyRaw(state, legal);
  if (s.off[s.turn] === CHECKERS) return finishGame(s);
  if (s.dice.length === 0 || legalMoves(s).length === 0) s = endTurn(s);
  return s;
}

function endTurn(s: TavlaState): TavlaState {
  return { ...s, turn: other(s.turn), dice: [], phase: 'rolling' };
}

function finishGame(s: TavlaState): TavlaState {
  const winner = s.turn;
  const mars = s.off[other(winner)] === 0;
  const points: 1 | 2 = mars ? 2 : 1;
  const score: [number, number] = [s.score[0], s.score[1]];
  score[winner] += points;
  const matchOver = score[winner] >= s.config.matchLength;
  return {
    ...s,
    dice: [],
    score,
    phase: matchOver ? 'matchOver' : 'gameOver',
    lastResult: { winner, points, mars },
    matchWinner: matchOver ? winner : null,
  };
}

/** Pip sayisi: o oyuncunun bitirmek icin gereken toplam adim. */
export function pipCount(s: Pick<TavlaState, 'board' | 'bar'>, p: Player): number {
  let pips = s.bar[p] * 25;
  for (let i = 0; i < 24; i++) {
    const c = count(s.board, i, p);
    if (c) pips += c * (p === 0 ? i + 1 : 24 - i);
  }
  return pips;
}

/** Tutarlilik kontrolu (testler icin): her oyuncunun 15 pulu var mi? */
export function totalCheckers(s: TavlaState, p: Player): number {
  let n = s.bar[p] + s.off[p];
  for (let i = 0; i < 24; i++) n += count(s.board, i, p);
  return n;
}
