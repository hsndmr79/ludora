// Texas Hold'em kural motoru (No-Limit) - saf fonksiyonlar (tarayicida pratik, sunucuda cevrimici).
//
// - 2-6 oyuncu, herkes ayni masa cipiyle (startStack) baslar. Oyun ici cip; gercek degeri yoktur.
// - Her elde Dealer (D) dugmesi bir sonraki oyuncuya gecer; solundaki kucuk kor (SB), onun solundaki buyuk kor (BB)
//   koyar. Iki kisilikte Dealer kucuk koru koyar ve el oncesi ilk konusur.
// - Herkese 2 kapali kart. Bahis turlari: el oncesi (preflop), Flop (3 ortak kart), Turn (4.), River (5.).
// - Hamleler: Pas Gec (fold), Kontrol (check), Gor (call), Artir (raise - en az bir onceki artirim kadar), All-In.
// - Tek oyuncu kalirsa potu alir. River sonrasinda kalanlar kartlarini acar; en iyi 5 kartlik el kazanir.
//   All-in durumunda yan potlar (side pot) ayri ayri dagitilir; esitlikte pot bolunur.
// - Korlar her BLIND_EVERY elde bir yukselir. Bir oyuncu disinda herkesin cipi bitince ya da el siniri
//   dolunca oyun biter; en cok cipi olan kazanir.

import { createDeck, shuffle, type Card, type Rng } from '../cards';
import { bestHand, type HandName } from './hand';

export interface PokerConfig {
  players: number;
  startStack: number;
  /** El siniri (dolunca en cok cipi olan kazanir). */
  maxHands: number;
}

export const DEFAULT_POKER: PokerConfig = { players: 6, startStack: 2000, maxHands: 40 };
export const SEAT_OPTIONS = [4, 6] as const;
export const BLIND_EVERY = 6;
const BLIND_LEVELS = [10, 15, 25, 40, 60, 100, 150, 250, 400, 600];

export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export type PokerActionType = 'fold' | 'check' | 'call' | 'raise' | 'allin';

export interface PokerEvent {
  type: PokerActionType | 'blinds' | 'deal' | 'win';
  seat: number;
  amount?: number;
}

export interface PotResult {
  amount: number;
  winners: number[];
  hand: HandName | null;
}

export interface HandResult {
  pots: PotResult[];
  /** Her koltugun bu elde net kazanci/kaybi. */
  net: number[];
  /** Kartlarini acan oyuncular ve en iyi elleri (pot tek kisiye kaldiysa bos). */
  shown: { seat: number; hand: HandName; best: string[] }[];
  showdown: boolean;
}

export interface PokerState {
  config: PokerConfig;
  deck: Card[];
  hole: Card[][];
  board: Card[];
  stacks: number[];
  /** Bu bahis turunda koyulan. */
  bets: number[];
  /** Bu elde toplam koyulan (pot hesabi). */
  committed: number[];
  folded: boolean[];
  allIn: boolean[];
  /** Cipi bittigi icin oyundan dusmus. */
  out: boolean[];
  acted: boolean[];
  dealer: number;
  sbSeat: number;
  bbSeat: number;
  sb: number;
  bb: number;
  street: Street;
  phase: 'betting' | 'handOver' | 'gameOver';
  turn: number;
  currentBet: number;
  minRaise: number;
  handNo: number;
  moves: number;
  lastEvent: PokerEvent | null;
  /** Koltuklarin bu turdaki son hamlesi (ekranda balon). */
  lastAction: (PokerActionType | null)[];
  result: HandResult | null;
  winner: number | null;
}

export class PokerError extends Error {}

export const pot = (s: Pick<PokerState, 'committed'>) => s.committed.reduce((a, b) => a + b, 0);
const n = (s: PokerState) => s.config.players;
const live = (s: PokerState, i: number) => !s.out[i] && !s.folded[i];
const canAct = (s: PokerState, i: number) => live(s, i) && !s.allIn[i];

function nextFrom(s: PokerState, from: number, ok: (i: number) => boolean): number {
  for (let k = 1; k <= n(s); k++) {
    const i = (from + k) % n(s);
    if (ok(i)) return i;
  }
  return -1;
}

export function normalizeConfig(raw: unknown): PokerConfig {
  const r = (raw ?? {}) as Partial<PokerConfig>;
  const players = (SEAT_OPTIONS as readonly number[]).includes(Number(r.players)) ? Number(r.players) : DEFAULT_POKER.players;
  return { ...DEFAULT_POKER, players };
}

export function blindsFor(handNo: number): { sb: number; bb: number } {
  const sb = BLIND_LEVELS[Math.min(BLIND_LEVELS.length - 1, Math.floor((handNo - 1) / BLIND_EVERY))];
  return { sb, bb: sb * 2 };
}

export function newGame(config: PokerConfig, rng: Rng): PokerState {
  const p = config.players;
  const base: PokerState = {
    config,
    deck: [],
    hole: Array.from({ length: p }, () => []),
    board: [],
    stacks: Array(p).fill(config.startStack),
    bets: Array(p).fill(0),
    committed: Array(p).fill(0),
    folded: Array(p).fill(false),
    allIn: Array(p).fill(false),
    out: Array(p).fill(false),
    acted: Array(p).fill(false),
    dealer: p - 1,
    sbSeat: 0,
    bbSeat: 1,
    sb: 0,
    bb: 0,
    street: 'preflop',
    phase: 'handOver',
    turn: 0,
    currentBet: 0,
    minRaise: 0,
    handNo: 0,
    moves: 0,
    lastEvent: null,
    lastAction: Array(p).fill(null),
    result: null,
    winner: null,
  };
  return startHand(base, rng);
}

function startHand(prev: PokerState, rng: Rng): PokerState {
  const p = n(prev);
  const out = prev.stacks.map((v) => v <= 0);
  let s: PokerState = {
    ...prev,
    out,
    deck: shuffle(createDeck(), rng),
    hole: Array.from({ length: p }, () => []),
    board: [],
    bets: Array(p).fill(0),
    committed: Array(p).fill(0),
    folded: Array(p).fill(false),
    allIn: Array(p).fill(false),
    acted: Array(p).fill(false),
    lastAction: Array(p).fill(null),
    street: 'preflop',
    phase: 'betting',
    result: null,
    handNo: prev.handNo + 1,
  };
  const playing = (i: number) => !s.out[i];
  const dealer = nextFrom(s, prev.dealer, playing);
  const heads = out.filter((o) => !o).length === 2;
  const sbSeat = heads ? dealer : nextFrom(s, dealer, playing);
  const bbSeat = nextFrom(s, sbSeat, playing);
  const { sb, bb } = blindsFor(s.handNo);
  s = { ...s, dealer, sbSeat, bbSeat, sb, bb };
  // Kartlar: herkese ikiser (dealer'in solundan baslayarak)
  const deck = s.deck.slice();
  const hole = s.hole.map((h) => h.slice());
  for (let r = 0; r < 2; r++)
    for (let k = 1; k <= p; k++) {
      const i = (dealer + k) % p;
      if (playing(i)) hole[i].push(deck.pop()!);
    }
  s = { ...s, deck, hole };
  s = post(s, sbSeat, sb);
  s = post(s, bbSeat, bb);
  s = { ...s, currentBet: bb, minRaise: bb, lastEvent: { type: 'blinds', seat: bbSeat, amount: bb } };
  const first = nextFrom(s, bbSeat, (i) => canAct(s, i));
  // Kimse konusamiyorsa (korlar herkesi all-in yaptiysa) dogrudan sona
  if (first < 0 || (s.stacks.filter((_, i) => canAct(s, i)).length <= 1 && s.bets.every((b, i) => !canAct(s, i) || b >= s.currentBet))) return runOut(s);
  return { ...s, turn: first };
}

function post(s: PokerState, seat: number, amount: number): PokerState {
  const a = Math.min(amount, s.stacks[seat]);
  const stacks = s.stacks.slice();
  const bets = s.bets.slice();
  const committed = s.committed.slice();
  const allIn = s.allIn.slice();
  stacks[seat] -= a;
  bets[seat] += a;
  committed[seat] += a;
  if (stacks[seat] === 0) allIn[seat] = true;
  return { ...s, stacks, bets, committed, allIn };
}

export interface Legal {
  canCheck: boolean;
  toCall: number;
  canRaise: boolean;
  /** Artir: toplam bahis (bu turda) en az / en fazla. */
  minTo: number;
  maxTo: number;
}

export function legalOf(s: PokerState, seat: number): Legal {
  const toCall = Math.max(0, s.currentBet - s.bets[seat]);
  const maxTo = s.bets[seat] + s.stacks[seat];
  const minTo = Math.min(maxTo, s.currentBet + s.minRaise);
  // Baska konusabilecek oyuncu yoksa artirmanin anlami yok
  const others = s.stacks.some((_, i) => i !== seat && canAct(s, i));
  return { canCheck: toCall === 0, toCall: Math.min(toCall, s.stacks[seat]), canRaise: others && maxTo > s.currentBet, minTo, maxTo };
}

export function act(s: PokerState, seat: number, type: PokerActionType, amount = 0): PokerState {
  if (s.phase !== 'betting') throw new PokerError('not betting');
  if (seat !== s.turn) throw new PokerError('not your turn');
  const L = legalOf(s, seat);
  let x = s;
  let evAmount: number | undefined;
  let kind: PokerActionType = type;
  const lastAction = s.lastAction.slice();
  if (type === 'fold') {
    const folded = s.folded.slice();
    folded[seat] = true;
    x = { ...s, folded };
  } else if (type === 'check') {
    if (!L.canCheck) throw new PokerError('cannot check');
  } else if (type === 'call') {
    if (L.toCall === 0) kind = 'check';
    else {
      x = post(s, seat, L.toCall);
      evAmount = L.toCall;
      if (x.allIn[seat]) kind = 'allin';
    }
  } else if (type === 'raise' || type === 'allin') {
    const to = type === 'allin' ? L.maxTo : Math.floor(Number(amount));
    if (type === 'raise' && !L.canRaise) throw new PokerError('cannot raise');
    if (type === 'raise' && (to < L.minTo || to > L.maxTo)) throw new PokerError('bad raise');
    if (to <= s.currentBet) {
      // All-in ama sadece gorme kadar (ya da daha az)
      x = post(s, seat, to - s.bets[seat]);
      evAmount = to - s.bets[seat];
      kind = 'allin';
    } else {
      const raiseBy = to - s.currentBet;
      x = post(s, seat, to - s.bets[seat]);
      evAmount = to;
      // Tam artirim ise asgari artirim buyur; her artirim konusma hakkini yeniden acar
      const minRaise = raiseBy >= s.minRaise ? raiseBy : s.minRaise;
      const acted = x.acted.map((a, i) => (i === seat ? a : false));
      x = { ...x, currentBet: to, minRaise, acted };
      kind = x.allIn[seat] ? 'allin' : 'raise';
      for (let i = 0; i < n(x); i++) if (i !== seat && lastAction[i] !== 'fold' && lastAction[i] !== 'allin') lastAction[i] = null;
    }
  } else throw new PokerError('unknown action');
  const acted = x.acted.slice();
  acted[seat] = true;
  lastAction[seat] = kind;
  x = { ...x, acted, lastAction, moves: s.moves + 1, lastEvent: { type: kind, seat, amount: evAmount } };
  return advance(x, seat);
}

function advance(s: PokerState, seat: number): PokerState {
  const remaining = s.folded.map((_, i) => live(s, i));
  if (remaining.filter(Boolean).length === 1) return award(s, false);
  const done = s.stacks.every((_, i) => !canAct(s, i) || (s.acted[i] && s.bets[i] === s.currentBet));
  if (!done) return { ...s, turn: nextFrom(s, seat, (i) => canAct(s, i)) };
  // Tur bitti
  const actors = s.stacks.filter((_, i) => canAct(s, i)).length;
  if (s.street === 'river') return award(s, true);
  if (actors <= 1) return runOut(s);
  return nextStreet(s);
}

const NEXT: Record<Street, Street> = { preflop: 'flop', flop: 'turn', turn: 'river', river: 'river' };

function dealBoard(s: PokerState, street: Street): PokerState {
  const deck = s.deck.slice();
  deck.pop(); // yakilan kart
  const k = street === 'flop' ? 3 : 1;
  const board = [...s.board];
  for (let i = 0; i < k; i++) board.push(deck.pop()!);
  return { ...s, deck, board, street };
}

function nextStreet(s: PokerState): PokerState {
  let x = dealBoard(s, NEXT[s.street]);
  const p = n(x);
  x = {
    ...x,
    bets: Array(p).fill(0),
    currentBet: 0,
    minRaise: x.bb,
    acted: Array(p).fill(false),
    lastAction: x.lastAction.map((a) => (a === 'fold' || a === 'allin' ? a : null)),
    lastEvent: { type: 'deal', seat: x.dealer },
  };
  return { ...x, turn: nextFrom(x, x.dealer, (i) => canAct(x, i)) };
}

/** Konusacak kimse kalmadi: kalan ortak kartlar acilir ve el sonuclanir. */
function runOut(s: PokerState): PokerState {
  let x = s;
  while (x.board.length < 5) x = dealBoard(x, x.board.length === 0 ? 'flop' : x.board.length === 3 ? 'turn' : 'river');
  return award(x, true);
}

/** Potlari (yan potlar dahil) dagitir. */
function award(s: PokerState, showdown: boolean): PokerState {
  const p = n(s);
  const stacks = s.stacks.slice();
  const net = s.committed.map((c) => -c);
  const pots: PotResult[] = [];
  const shown: HandResult['shown'] = [];
  const contenders = s.folded.map((_, i) => live(s, i));
  if (!showdown) {
    const w = contenders.indexOf(true);
    const amount = pot(s);
    stacks[w] += amount;
    net[w] += amount;
    pots.push({ amount, winners: [w], hand: null });
  } else {
    const evals = s.hole.map((h, i) => (contenders[i] ? bestHand([...h, ...s.board]) : null));
    for (let i = 0; i < p; i++) if (evals[i]) shown.push({ seat: i, hand: evals[i]!.name, best: evals[i]!.best.map((c) => c.id) });
    const levels = [...new Set(s.committed.filter((c) => c > 0))].sort((a, b) => a - b);
    let prev = 0;
    for (const lv of levels) {
      const amount = s.committed.reduce((a, c) => a + Math.max(0, Math.min(c, lv) - prev), 0);
      const elig = s.committed.map((c, i) => c >= lv && contenders[i]);
      let winners: number[] = [];
      if (elig.some(Boolean)) {
        const top = Math.max(...evals.map((e, i) => (elig[i] && e ? e.score : -1)));
        winners = evals.map((e, i) => (elig[i] && e && e.score === top ? i : -1)).filter((i) => i >= 0);
      } else {
        // Kimsenin karsilamadigi fazla bahis sahibine doner
        winners = s.committed.map((c, i) => (c >= lv ? i : -1)).filter((i) => i >= 0);
      }
      const share = Math.floor(amount / winners.length);
      let rest = amount - share * winners.length;
      // Artan cip dealer'in solundaki ilk kazanana
      const order = winners.slice().sort((a, b) => ((a - s.dealer - 1 + p) % p) - ((b - s.dealer - 1 + p) % p));
      for (const w of order) {
        const g = share + (rest > 0 ? 1 : 0);
        if (rest > 0) rest--;
        stacks[w] += g;
        net[w] += g;
      }
      const last = pots[pots.length - 1];
      const hand = elig.some(Boolean) ? (evals[winners[0]]?.name ?? null) : null;
      if (last && last.winners.join() === winners.join()) last.amount += amount;
      else pots.push({ amount, winners, hand });
      prev = lv;
    }
  }
  const lastWin = pots[0]?.winners[0] ?? 0;
  const x: PokerState = {
    ...s,
    stacks,
    bets: Array(p).fill(0),
    phase: 'handOver',
    result: { pots, net, shown, showdown },
    moves: s.moves + 1,
    lastEvent: { type: 'win', seat: lastWin, amount: pots.reduce((a, q) => a + q.amount, 0) },
  };
  const alive = stacks.filter((v) => v > 0).length;
  if (alive <= 1 || x.handNo >= x.config.maxHands) {
    const winner = stacks.reduce((b, v, i) => (v > stacks[b] ? i : b), 0);
    return { ...x, phase: 'gameOver', winner };
  }
  return x;
}

export function nextHand(s: PokerState, rng: Rng): PokerState {
  if (s.phase !== 'handOver') throw new PokerError('hand not over');
  return startHand(s, rng);
}
