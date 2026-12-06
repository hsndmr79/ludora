// Tavla sunucu adaptoru. Zarlar sunucuda guvenli rastgele sayi ureteciyle atilir.
// Tavlada gizli bilgi yoktur; acik durum tum oyunculara aynidir.
import { move, newMatch, nextGame, roll, TavlaError, type Move, type TavlaConfig, type TavlaState } from '../games/tavla/engine';
import { chooseSequence } from '../games/tavla/bot';
import { pickRounds } from '../games/rounds';
import { GameRuleError, type GameAdapter } from './adapter';

export type TavlaAction = { type: 'roll' } | { type: 'move'; move: Move } | { type: 'nextGame' };

function wrap<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof TavlaError) throw new GameRuleError(e.message);
    throw e;
  }
}

export const tavlaAdapter: GameAdapter<TavlaState, TavlaAction, TavlaConfig> = {
  id: 'tavla',
  normalizeConfig(raw) {
    const m = (raw as Partial<TavlaConfig> | null)?.matchLength;
    return { matchLength: pickRounds(m) };
  },
  seatsFor: () => 2,
  init: (c, rng) => newMatch(c, rng),
  act(s, seat, a, rng) {
    if (a.type === 'nextGame') {
      if (s.phase !== 'gameOver') throw new GameRuleError('game not over');
      return nextGame(s, rng);
    }
    if (seat !== s.turn) throw new GameRuleError('not your turn');
    if (a.type === 'roll') return wrap(() => roll(s, rng));
    if (a.type === 'move') {
      const m = a.move;
      if (!m || (m.from !== 'bar' && typeof m.from !== 'number') || (m.to !== 'off' && typeof m.to !== 'number') || typeof m.die !== 'number') throw new GameRuleError('bad move');
      return wrap(() => move(s, { from: m.from, to: m.to, die: m.die }));
    }
    throw new GameRuleError('unknown action');
  },
  publicView: (s) => s,
  privateView: () => null,
  turnOf: (s) => (s.phase === 'rolling' || s.phase === 'moving' ? s.turn : null),
  botAction(s, _seat, rng, level = 'normal'): TavlaAction {
    if (s.phase === 'rolling') return { type: 'roll' };
    const seq = chooseSequence(s, rng, level);
    return { type: 'move', move: seq[0] };
  },
  autoAdvance: (s, rng) => (s.phase === 'gameOver' ? nextGame(s, rng) : null),
  isOver: (s) => s.phase === 'matchOver',
  tally: (prev, s) => (s.lastResult && s.lastResult !== prev?.lastResult && s.lastResult.mars ? [{ seat: s.lastResult.winner, key: 'mars' as const }] : []),
  winners: (s) => (s.phase === 'matchOver' && s.matchWinner !== null ? [s.matchWinner] : []),
};
