import type { Card } from '../games/cards';
import { newGame, nextHand, playCard, PistiError, sideOf, type PistiConfig, type PistiState } from '../games/pisti/engine';
import { chooseCard } from '../games/pisti/bot';
import { pickRounds } from '../games/rounds';
import { GameRuleError, type GameAdapter } from './adapter';

export type PistiAction = { type: 'play'; cardId: string } | { type: 'nextHand' };

/** Istemcinin gordugu Pisti masasi. Kapali kartlar null'dur; destenin sirasi ve rakip elleri yoktur. */
export interface PistiPublic {
  config: PistiConfig;
  pile: (Card | null)[];
  deckCount: number;
  handCounts: number[];
  capturedCounts: number[];
  pistiPoints: number[];
  totals: number[];
  turn: number;
  phase: PistiState['phase'];
  handNo: number;
  moves: number;
  lastEvent: {
    type: 'play' | 'capture';
    seat: number;
    card: Card;
    /** Alinan kartlardan acik olanlar (kapali baslangic kartlari gosterilmez). */
    takenVisible?: Card[];
    pisti?: number;
  } | null;
  lastHandScores: PistiState['lastHandScores'];
  winnerSide: number | null;
}

function wrap<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof PistiError) throw new GameRuleError(e.message);
    throw e;
  }
}

export const pistiAdapter: GameAdapter<PistiState, PistiAction, PistiConfig> = {
  id: 'pisti',
  normalizeConfig(raw) {
    const r = (raw ?? {}) as Partial<PistiConfig>;
    const players = r.players === 4 ? 4 : 2;
    const target = r.target === 151 ? 151 : 101;
    const base = { players, teams: players === 4 && !!r.teams, target } as PistiConfig;
    return r.hands != null ? { ...base, hands: pickRounds(r.hands) } : base;
  },
  seatsFor: (c) => c.players,
  init: (c, rng) => newGame(c, rng, c.players - 1),
  act(s, seat, a, rng) {
    if (a.type === 'play') return wrap(() => playCard(s, seat, a.cardId));
    if (a.type === 'nextHand') {
      if (s.phase !== 'handOver') throw new GameRuleError('hand not over');
      return nextHand(s, rng);
    }
    throw new GameRuleError('unknown action');
  },
  publicView(s, prev): PistiPublic {
    const visibleFrom = s.pileHidden;
    let lastEvent: PistiPublic['lastEvent'] = null;
    if (s.lastEvent) {
      const ev = s.lastEvent;
      const prevHidden = prev?.pileHidden ?? 0;
      lastEvent = {
        type: ev.type,
        seat: ev.seat,
        card: ev.card,
        pisti: ev.pisti,
        takenVisible: ev.taken ? ev.taken.slice(prevHidden) : undefined,
      };
    }
    return {
      config: s.config,
      pile: s.pile.map((c, i) => (i < visibleFrom ? null : c)),
      deckCount: s.deck.length,
      handCounts: s.hands.map((h) => h.length),
      capturedCounts: s.captured.map((c) => c.length),
      pistiPoints: s.pistiPoints,
      totals: s.totals,
      turn: s.turn,
      phase: s.phase,
      handNo: s.handNo,
      moves: s.moves,
      lastEvent,
      lastHandScores: s.lastHandScores,
      winnerSide: s.winnerSide,
    };
  },
  privateView: (s, seat) => s.hands[seat] ?? [],
  turnOf: (s) => (s.phase === 'playing' ? s.turn : null),
  botAction: (s, seat, rng, level = 'normal') => ({ type: 'play', cardId: chooseCard(s, seat, rng, level).id }),
  autoAdvance: (s, rng) => (s.phase === 'handOver' ? nextHand(s, rng) : null),
  isOver: (s) => s.phase === 'gameOver',
  tally: (prev, s) => (s.lastEvent && s.lastEvent !== prev?.lastEvent && s.lastEvent.pisti ? [{ seat: s.lastEvent.seat, key: 'pisti' as const }] : []),
  winners: (s) =>
    s.phase !== 'gameOver' || s.winnerSide === null
      ? []
      : Array.from({ length: s.config.players }, (_, i) => i).filter((i) => sideOf(s.config, i) === s.winnerSide),
};
