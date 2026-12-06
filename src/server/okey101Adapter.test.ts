import { describe, expect, it } from 'vitest';
import type { Rng } from '../games/cards';
import { okey101Adapter as A, type Okey101Public } from './okey101Adapter';
import { GameRuleError } from './adapter';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

describe('101 sunucu adaptoru', () => {
  it('ayarlar sinirlanir', () => {
    expect(A.normalizeConfig({ hands: 50, teams: 1 })).toEqual({ hands: 5, teams: true, assist: true });
    expect(A.normalizeConfig({ hands: 9, assist: false })).toEqual({ hands: 9, teams: false, assist: false });
    expect(A.normalizeConfig({ hands: 'abc' })).toEqual({ hands: 5, teams: false, assist: true });
    expect(A.normalizeConfig(null)).toEqual({ hands: 5, teams: false, assist: true });
  });

  it('acik gorunumde eller ve deste yok', () => {
    const s = A.init(A.normalizeConfig({}), seeded(1));
    const pub = A.publicView(s, null) as Okey101Public;
    const text = JSON.stringify(pub);
    for (const h of s.hands) for (const t of h) expect(text).not.toContain(`"${t.id}"`);
    for (const t of s.pile) expect(text).not.toContain(`"${t.id}"`);
    expect(pub.handCounts.reduce((a, b) => a + b, 0)).toBe(85);
  });

  it('gecersiz eylemler reddedilir', () => {
    const s = A.init(A.normalizeConfig({}), seeded(2));
    expect(() => A.act(s, s.turn, { type: 'open', groups: 'x' } as any, seeded(1))).toThrow(GameRuleError);
    expect(() => A.act(s, (s.turn + 1) % 4, { type: 'discard', tileId: 'x' }, seeded(1))).toThrow(GameRuleError);
  });

  it('botlarla sunucu akisi oyun sonuna kadar gider (tekli ve esli)', () => {
    for (const teams of [false, true]) {
      const rng = seeded(31);
      let s = A.init({ hands: 2, teams }, rng);
      let guard = 0;
      while (!A.isOver(s)) {
        const turn = A.turnOf(s);
        s = turn === null ? A.autoAdvance(s, rng)! : A.act(s, turn, A.botAction(s, turn, rng), rng);
        if (++guard > 20000) throw new Error('bitmedi');
      }
      expect(s.history).toHaveLength(2);
      expect(A.winners(s).length).toBe(s.config.teams ? 2 : 1);
    }
  }, 200_000);
});
