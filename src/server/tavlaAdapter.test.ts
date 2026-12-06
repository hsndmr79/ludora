import { describe, expect, it } from 'vitest';
import type { Rng } from '../games/cards';
import { CHECKERS, totalCheckers } from '../games/tavla/engine';
import { tavlaAdapter as A } from './tavlaAdapter';
import { GameRuleError } from './adapter';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

describe('Tavla sunucu adaptoru', () => {
  it('ayarlar', () => {
    expect(A.normalizeConfig({ matchLength: 9 })).toEqual({ matchLength: 9 });
    expect(A.normalizeConfig({ matchLength: 7 })).toEqual({ matchLength: 5 });
    expect(A.normalizeConfig({ matchLength: 99 })).toEqual({ matchLength: 5 });
  });

  it('sira disi oyuncu ve gecersiz hamle reddedilir', () => {
    const s = A.init({ matchLength: 3 }, seeded(1));
    const other = 1 - s.turn;
    expect(() => A.act(s, other, { type: 'roll' }, seeded(2))).toThrow(GameRuleError);
    expect(() => A.act(s, s.turn, { type: 'move', move: { from: 0, to: 'off', die: 6 } }, seeded(2))).toThrow(GameRuleError);
    expect(() => A.act(s, s.turn, { type: 'move', move: null as any }, seeded(2))).toThrow(GameRuleError);
  });

  it('botlarla sunucu akisi mac sonuna kadar gider', () => {
    const rng = seeded(11);
    let s = A.init({ matchLength: 3 }, rng);
    let guard = 0;
    while (!A.isOver(s)) {
      const turn = A.turnOf(s);
      s = turn === null ? A.autoAdvance(s, rng)! : A.act(s, turn, A.botAction(s, turn, rng), rng);
      expect(totalCheckers(s, 0)).toBe(CHECKERS);
      expect(totalCheckers(s, 1)).toBe(CHECKERS);
      if (++guard > 20000) throw new Error('bitmedi');
    }
    expect(s.matchWinner).not.toBeNull();
    expect(A.winners(s)).toEqual([s.matchWinner]);
  }, 120_000);
});
