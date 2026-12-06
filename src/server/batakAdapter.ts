// Ihaleli Batak sunucu adaptoru.
import type { Card, Suit } from '../games/cards';
import { BatakError, chooseTrump, newGame, nextHand, normalizeConfig, placeBid, playCard, type BatakConfig, type BatakState } from '../games/batak/engine';
import { chooseBid, chooseCard, chooseTrumpSuit } from '../games/batak/bot';
import { GameRuleError, type GameAdapter } from './adapter';

export type BatakAction = { type: 'bid'; bid: number } | { type: 'trump'; suit: Suit } | { type: 'play'; cardId: string } | { type: 'nextHand' };

/** Herkese acik masa: eller yok, sadece kart sayilari. */
export type BatakPublic = Omit<BatakState, 'hands'> & { handCounts: number[] };

function wrap<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof BatakError) throw new GameRuleError(e.message);
    throw e;
  }
}

export const batakAdapter: GameAdapter<BatakState, BatakAction, BatakConfig> = {
  id: 'batak',
  normalizeConfig,
  seatsFor: () => 4,
  init: (c, rng) => newGame(c, rng),
  act(s, seat, a, rng) {
    switch (a?.type) {
      case 'bid':
        return wrap(() => placeBid(s, seat, Number(a.bid)));
      case 'trump':
        return wrap(() => chooseTrump(s, seat, a.suit));
      case 'play':
        return wrap(() => playCard(s, seat, String(a.cardId)));
      case 'nextHand':
        if (s.phase !== 'handOver') throw new GameRuleError('hand not over');
        return nextHand(s, rng);
      default:
        throw new GameRuleError('unknown action');
    }
  },
  publicView(s): BatakPublic {
    const { hands, ...rest } = s;
    return { ...rest, handCounts: hands.map((h) => h.length) };
  },
  privateView: (s, seat) => s.hands[seat] ?? [],
  turnOf: (s) => (s.phase === 'bid' || s.phase === 'trump' || s.phase === 'play' ? s.turn : null),
  botAction(s, seat, rng, level = 'normal'): BatakAction {
    if (s.phase === 'bid') return { type: 'bid', bid: chooseBid(s, seat, rng, level) };
    if (s.phase === 'trump') return { type: 'trump', suit: chooseTrumpSuit(s, seat) };
    return { type: 'play', cardId: chooseCard(s, seat, rng, level).id };
  },
  autoAdvance: (s, rng) => (s.phase === 'handOver' ? nextHand(s, rng) : null),
  isOver: (s) => s.phase === 'gameOver',
  winners: (s) => (s.phase === 'gameOver' && s.winner !== null ? [s.winner] : []),
};

/** Istemci: acik durum + kendi elimden ekranin kullanacagi durum (rakip kartlari yer tutucu). */
export function batakViewState(pub: BatakPublic, me: number, myHand: Card[]): BatakState {
  const dummy = (k: string): Card => ({ id: k, suit: 'S', rank: '2' });
  return { ...pub, hands: pub.handCounts.map((n, seat) => (seat === me ? myHand : Array.from({ length: n }, (_, i) => dummy(`h${seat}-${i}`)))) } as BatakState;
}
