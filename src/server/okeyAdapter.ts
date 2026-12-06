// Okey / Canak Okey sunucu adaptoru.
import type { Tile } from '../games/okey/tiles';
import {
  DEFAULT_OKEY,
  discard,
  draw,
  finish,
  newGame,
  nextHand,
  OkeyError,
  showIndicator,
  takeableDiscard,
  type OkeyConfig,
  type OkeyState,
} from '../games/okey/engine';
import { botShouldShow, chooseDiscard, chooseDraw } from '../games/okey/bot';
import { pickRounds } from '../games/rounds';
import { GameRuleError, type GameAdapter } from './adapter';

export type OkeyAction =
  | { type: 'draw'; from: 'pile' | 'discard' }
  | { type: 'discard'; tileId: string }
  | { type: 'finish'; tileId: string }
  | { type: 'show' }
  | { type: 'nextHand' };

/** Herkese acik Okey masasi: eller ve deste yok, sadece sayilari. */
export type OkeyPublic = Omit<OkeyState, 'hands' | 'pile'> & { handCounts: number[]; pileCount: number };

function wrap<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof OkeyError) throw new GameRuleError(e.message);
    throw e;
  }
}

export const okeyAdapter: GameAdapter<OkeyState, OkeyAction, OkeyConfig> = {
  id: 'okey',
  normalizeConfig(raw) {
    const r = (raw ?? {}) as Partial<OkeyConfig>;
    const mode = r.mode === 'canak' ? 'canak' : 'classic';
    return { ...DEFAULT_OKEY, mode, hands: pickRounds(r.hands) };
  },
  seatsFor: () => 4,
  init: (c, rng) => newGame(c, rng),
  act(s, seat, a, rng) {
    switch (a?.type) {
      case 'draw':
        return wrap(() => draw(s, seat, a.from === 'discard' ? 'discard' : 'pile'));
      case 'discard':
        return wrap(() => discard(s, seat, String(a.tileId)));
      case 'finish':
        return wrap(() => finish(s, seat, String(a.tileId)));
      case 'show':
        return wrap(() => showIndicator(s, seat));
      case 'nextHand':
        if (s.phase !== 'handOver') throw new GameRuleError('hand not over');
        return nextHand(s, rng);
      default:
        throw new GameRuleError('unknown action');
    }
  },
  publicView(s): OkeyPublic {
    const { hands, pile, ...rest } = s;
    let lastEvent = s.lastEvent;
    // Ortadan cekilen tas gizli kalir
    if (lastEvent?.type === 'draw' && lastEvent.from === 'pile') lastEvent = { ...lastEvent, tile: undefined };
    return { ...rest, lastEvent, handCounts: hands.map((h) => h.length), pileCount: pile.length };
  },
  privateView: (s, seat) => ({ hand: s.hands[seat] ?? [] }),
  turnOf: (s) => (s.phase === 'draw' || s.phase === 'discard' ? s.turn : null),
  botAction(s, seat, rng): OkeyAction {
    if (botShouldShow(s, seat)) return { type: 'show' };
    if (s.phase === 'draw') return { type: 'draw', from: takeableDiscard(s, seat) ? chooseDraw(s, seat, rng) : 'pile' };
    const d = chooseDiscard(s, seat, rng);
    return d.finish ? { type: 'finish', tileId: d.tileId } : { type: 'discard', tileId: d.tileId };
  },
  autoAdvance: (s, rng) => (s.phase === 'handOver' ? nextHand(s, rng) : null),
  isOver: (s) => s.phase === 'gameOver',
  tally: (prev, s) =>
    prev && prev.phase !== 'handOver' && prev.phase !== 'gameOver' && (s.phase === 'handOver' || s.phase === 'gameOver') && s.result?.winner != null && (s.result.kind === 'okey' || s.result.kind === 'pairsOkey') ? [{ seat: s.result.winner, key: 'okeyFinish' as const }] : [],
  winners: (s) => (s.phase === 'gameOver' && s.winner !== null ? [s.winner] : []),
};

/** Istemci: acik durum + kendi elinden OkeyBoard'un kullanacagi durumu kurar (rakip taslari yer tutucu). */
export function okeyViewState(pub: OkeyPublic, me: number, myHand: Tile[]): OkeyState {
  const dummy = (k: string): Tile => ({ id: k, color: 0, num: 1 });
  return {
    ...pub,
    hands: pub.handCounts.map((n, seat) => (seat === me ? myHand : Array.from({ length: n }, (_, i) => dummy(`h${seat}-${i}`)))),
    pile: Array.from({ length: pub.pileCount }, (_, i) => dummy(`p${i}`)),
  } as OkeyState;
}

