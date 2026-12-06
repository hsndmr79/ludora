// Texas Hold'em sunucu adaptoru.
import type { Card } from '../games/cards';
import { act, newGame, nextHand, normalizeConfig, PokerError, type PokerActionType, type PokerConfig, type PokerState } from '../games/poker/engine';
import { chooseAction } from '../games/poker/bot';
import { GameRuleError, type GameAdapter } from './adapter';

export type PokerAction = { type: PokerActionType; amount?: number } | { type: 'nextHand' };

/** Herkese acik masa: deste yok; kapali kartlar sadece el sonunda acilanlar icin gorunur. */
export type PokerPublic = Omit<PokerState, 'deck' | 'hole'> & { hole: (Card[] | null)[]; holeCounts: number[] };

const ACTIONS: PokerActionType[] = ['fold', 'check', 'call', 'raise', 'allin'];

function wrap<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof PokerError) throw new GameRuleError(e.message);
    throw e;
  }
}

export const pokerAdapter: GameAdapter<PokerState, PokerAction, PokerConfig> = {
  id: 'poker',
  normalizeConfig,
  seatsFor: (c) => c.players,
  init: (c, rng) => newGame(c, rng),
  act(s, seat, a, rng) {
    if (a?.type === 'nextHand') {
      if (s.phase !== 'handOver') throw new GameRuleError('hand not over');
      return nextHand(s, rng);
    }
    if (!ACTIONS.includes(a?.type as PokerActionType)) throw new GameRuleError('unknown action');
    return wrap(() => act(s, seat, a.type as PokerActionType, Number((a as { amount?: number }).amount ?? 0)));
  },
  publicView(s): PokerPublic {
    const { deck, hole, ...rest } = s;
    const shown = new Set(s.phase !== 'betting' && s.result?.showdown ? s.result.shown.map((x) => x.seat) : []);
    return { ...rest, hole: hole.map((h, i) => (shown.has(i) ? h : null)), holeCounts: hole.map((h) => h.length) };
  },
  privateView: (s, seat) => s.hole[seat] ?? [],
  turnOf: (s) => (s.phase === 'betting' ? s.turn : null),
  botAction: (s, seat, rng, level = 'normal') => chooseAction(s, seat, rng, level),
  autoAdvance: (s, rng) => (s.phase === 'handOver' ? nextHand(s, rng) : null),
  isOver: (s) => s.phase === 'gameOver',
  winners: (s) => (s.phase === 'gameOver' && s.winner !== null ? [s.winner] : []),
};

/** Istemci: acik durum + kendi kartlarim -> ekranin kullandigi durum. */
export function pokerViewState(pub: PokerPublic, me: number, mine: Card[]): PokerState & { revealed: (Card[] | null)[] } {
  const hole = pub.holeCounts.map((k, i) => (i === me ? mine : (pub.hole[i] ?? Array.from({ length: k }, (_, j) => ({ id: `x${i}-${j}`, suit: 'S', rank: '2' }) as Card))));
  return { ...pub, deck: [], hole, revealed: pub.hole };
}
