// Carpan Rulet sunucu adaptoru: herkes ayni masada, ayni carkta oynar.
// Her oyuncu masaya ayni puanla (POINTS) baslar. Her turda herkes bahsini koyup "hazir" der;
// herkes hazir olunca simsek sayilari ve kazanan sayi sunucuda cekilir, kazanclar puana eklenir.
// Belirlenen tur sayisi bitince en cok puani olan masayi (potu) kazanir.
import type { Rng } from '../games/cards';
import { SPOTS, drawLightning, settle, spinNumber, type Bets, type Lightning } from '../games/rulet/engine';
import { GameRuleError, type GameAdapter } from './adapter';

export interface RuletConfig {
  players: number;
  rounds: number;
}

export const RULET_POINTS = 1000;
export const RULET_ROUNDS = [5, 10, 15] as const;
export const RULET_PLAYERS = [2, 3, 4, 5] as const;
/** Bir turda masaya konabilecek en fazla bahis (puan). */
export const RULET_MAX_BET = 500;

export interface RuletSeatResult {
  bets: Bets;
  staked: number;
  returned: number;
  net: number;
  lightningHit: boolean;
}

export interface RuletState {
  config: RuletConfig;
  round: number;
  phase: 'bet' | 'result' | 'over';
  points: number[];
  /** Bu turun bahisleri; null = henuz hazir degil. */
  bets: (Bets | null)[];
  /** Son turun sonucu (istemci canlandirir). */
  last: { round: number; number: number; lightning: Lightning[]; seats: RuletSeatResult[] } | null;
  history: number[];
}

export type RuletAction = { type: 'bet'; bets: Bets };

const pick = <T,>(xs: readonly T[], v: unknown, d: T): T => (xs.includes(v as T) ? (v as T) : d);

function cleanBets(raw: unknown, budget: number): Bets {
  if (!raw || typeof raw !== 'object') throw new GameRuleError('bad bets');
  const out: Bets = {};
  let total = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!SPOTS.has(k)) throw new GameRuleError('bad spot');
    if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0) throw new GameRuleError('bad amount');
    out[k] = v;
    total += v;
  }
  if (total > Math.min(budget, RULET_MAX_BET)) throw new GameRuleError('not enough points');
  return out;
}

function resolve(s: RuletState, rng: Rng): RuletState {
  const lightning = drawLightning(rng);
  const number = spinNumber(rng);
  const seats: RuletSeatResult[] = s.bets.map((b) => {
    const r = settle(b ?? {}, number, lightning);
    return { bets: b ?? {}, staked: r.staked, returned: r.returned, net: r.net, lightningHit: r.bets.some((x) => x.lightning) };
  });
  return {
    ...s,
    phase: 'result',
    points: s.points.map((p, i) => p + seats[i]!.net),
    last: { round: s.round, number, lightning, seats },
    history: [...s.history, number].slice(-30),
  };
}

/** Bu turda bahis bekleyen ilk koltuk (puani bitenler otomatik hazirdir). */
const waiting = (s: RuletState) => s.bets.findIndex((b) => b === null);

function startRound(s: RuletState, round: number): RuletState {
  return { ...s, round, phase: 'bet', bets: s.points.map((p) => (p > 0 ? null : {})) };
}

/** Bot bahsi: puaninin kucuk bir kismini 1-3 yere dagitir. */
export function botBets(points: number, rng: Rng): Bets {
  if (points <= 0) return {};
  const keys = [...SPOTS.keys()];
  const even = ['red', 'black', 'odd', 'even', 'low', 'high', 'dz:1', 'dz:2', 'dz:3', 'col:1', 'col:2', 'col:3'];
  const budget = Math.max(1, Math.min(RULET_MAX_BET, Math.round(points * (0.04 + rng() * 0.08))));
  const out: Bets = {};
  const n = 1 + Math.floor(rng() * 3);
  let left = budget;
  for (let i = 0; i < n && left > 0; i++) {
    const pool = rng() < 0.55 ? even : keys.filter((k) => k.startsWith('n:'));
    const k = pool[Math.floor(rng() * pool.length)]!;
    const amt = i === n - 1 ? left : Math.max(1, Math.round(left * (0.3 + rng() * 0.4)));
    out[k] = (out[k] ?? 0) + amt;
    left -= amt;
  }
  return out;
}

export const ruletAdapter: GameAdapter<RuletState, RuletAction, RuletConfig> = {
  id: 'rulet',
  normalizeConfig: (raw) => {
    const r = (raw ?? {}) as Partial<RuletConfig>;
    return { players: pick(RULET_PLAYERS, r.players, 4), rounds: pick(RULET_ROUNDS, r.rounds, 10) };
  },
  seatsFor: (c) => c.players,
  init: (config) => startRound({ config, round: 0, phase: 'bet', points: Array(config.players).fill(RULET_POINTS), bets: [], last: null, history: [] }, 1),
  act: (s, seat, a, rng) => {
    if (s.phase !== 'bet') throw new GameRuleError('not betting');
    if (seat < 0 || seat >= s.points.length) throw new GameRuleError('bad seat');
    if (s.bets[seat] !== null) throw new GameRuleError('already ready');
    if (a?.type !== 'bet') throw new GameRuleError('unknown action');
    const bets = cleanBets(a.bets, s.points[seat]!);
    const next = { ...s, bets: s.bets.map((b, i) => (i === seat ? bets : b)) };
    return waiting(next) === -1 ? resolve(next, rng) : next;
  },
  publicView: (s) => s,
  privateView: () => null,
  turnOf: (s) => {
    if (s.phase !== 'bet') return null;
    const w = waiting(s);
    return w === -1 ? null : w;
  },
  botAction: (s, seat, rng) => ({ type: 'bet', bets: botBets(s.points[seat] ?? 0, rng) }),
  autoAdvance: (s) => {
    if (s.phase !== 'result') return null;
    if (s.round >= s.config.rounds || s.points.every((p) => p <= 0)) return { ...s, phase: 'over' };
    return startRound(s, s.round + 1);
  },
  isOver: (s) => s.phase === 'over',
  /** Herkes esit puanla bitirdi: kazanan yok, girisler geri verilir. */
  isDraw: (s) => s.phase === 'over' && s.points.every((p) => p === s.points[0]),
  winners: (s) => {
    if (s.phase !== 'over') return [];
    const best = Math.max(...s.points);
    const top = s.points.map((p, i) => (p === best ? i : -1)).filter((i) => i >= 0);
    return top.length === s.points.length ? [] : top;
  },
};
