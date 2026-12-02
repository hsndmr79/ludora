import { describe, expect, it } from 'vitest';
import type { Rng } from '../games/cards';
import { okeyAdapter as A, okeyViewState, type OkeyPublic } from './okeyAdapter';
import { GameRuleError } from './adapter';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

describe('Okey sunucu adaptoru', () => {
  it('acik gorunumde kimsenin eli ve deste yok; ortadan cekilen tas gizli', () => {
    const s = A.init(A.normalizeConfig({ mode: 'canak' }), seeded(1));
    const pub = A.publicView(s, null) as OkeyPublic;
    const text = JSON.stringify(pub);
    for (const h of s.hands) for (const t of h) expect(text).not.toContain(`"${t.id}"`);
    for (const t of s.pile) expect(text).not.toContain(`"${t.id}"`);
    expect(pub.handCounts.reduce((a, b) => a + b, 0)).toBe(57);
    expect(pub.pileCount).toBe(48);

    const seat = s.turn;
    const afterDiscard = A.act(s, seat, { type: 'discard', tileId: s.hands[seat][0].id }, seeded(2));
    const next = afterDiscard.turn;
    const drawn = A.act(afterDiscard, next, { type: 'draw', from: 'pile' }, seeded(3));
    const pub2 = A.publicView(drawn, afterDiscard) as OkeyPublic;
    expect(pub2.lastEvent?.tile).toBeUndefined();
  });

  it('istemci gorunumu: kendi elim gercek, digerleri yer tutucu', () => {
    const s = A.init(A.normalizeConfig({}), seeded(4));
    const pub = A.publicView(s, null) as OkeyPublic;
    const v = okeyViewState(pub, 2, s.hands[2]);
    expect(v.hands[2]).toEqual(s.hands[2]);
    expect(v.hands[1]).toHaveLength(s.hands[1].length);
    expect(v.hands[1][0].id).not.toBe(s.hands[1][0].id);
  });

  it('sira disi hamle reddedilir', () => {
    const s = A.init(A.normalizeConfig({}), seeded(5));
    const other = (s.turn + 1) % 4;
    expect(() => A.act(s, other, { type: 'discard', tileId: s.hands[other][0].id }, seeded(1))).toThrow(GameRuleError);
  });

  it('botlarla sunucu akisi oyun sonuna kadar gider', () => {
    const rng = seeded(21);
    let s = A.init({ ...A.normalizeConfig({ mode: 'classic' }), startPoints: 4 }, rng);
    let guard = 0;
    while (!A.isOver(s)) {
      const turn = A.turnOf(s);
      s = turn === null ? A.autoAdvance(s, rng)! : A.act(s, turn, A.botAction(s, turn, rng), rng);
      if (++guard > 20000) throw new Error('bitmedi');
    }
    expect(s.winner).not.toBeNull();
    expect(A.winners(s)).toEqual([s.winner]);
  }, 200_000);
});
