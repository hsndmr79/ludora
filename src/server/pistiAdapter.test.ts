import { describe, expect, it } from 'vitest';
import type { Rng } from '../games/cards';
import { pistiAdapter as A, type PistiPublic } from './pistiAdapter';
import { GameRuleError } from './adapter';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

describe('Pisti sunucu adaptoru', () => {
  it('ayarlari guvenli hale getirir', () => {
    expect(A.normalizeConfig({ players: 4, teams: true, target: 151 })).toEqual({ players: 4, teams: true, target: 151 });
    expect(A.normalizeConfig({ players: 9, teams: true, target: 5 })).toEqual({ players: 2, teams: false, target: 101 });
    expect(A.normalizeConfig(null)).toEqual({ players: 2, teams: false, target: 101 });
  });

  it('el sayisi secilirse oyun o kadar elde biter', () => {
    expect(A.normalizeConfig({ players: 2, hands: 3 })).toEqual({ players: 2, teams: false, target: 101, hands: 3 });
    expect(A.normalizeConfig({ players: 2, hands: 4 })).toEqual({ players: 2, teams: false, target: 101, hands: 5 });
    const rng = seeded(9);
    let s = A.init(A.normalizeConfig({ players: 2, hands: 1 }), rng);
    let guard = 0;
    while (s.phase === 'playing' && guard++ < 200) {
      const card = s.hands[s.turn][0];
      s = A.act(s, s.turn, { type: 'play', cardId: card.id }, rng);
    }
    // tek el: berabere degilse oyun biter
    if (s.totals[0] !== s.totals[1]) expect(s.phase).toBe('gameOver');
    else expect(s.phase).toBe('handOver');
  });

  it('herkese acik gorunumde rakip eli, deste sirasi ve kapali kartlar yok', () => {
    const s = A.init({ players: 2, teams: false, target: 101 }, seeded(1));
    const pub = A.publicView(s, null) as PistiPublic;
    const text = JSON.stringify(pub);
    for (const c of s.hands[0]) expect(text).not.toContain(`"id":"${c.id}"`);
    for (const c of s.hands[1]) expect(text).not.toContain(`"id":"${c.id}"`);
    for (const c of s.deck) expect(text).not.toContain(`"id":"${c.id}"`);
    expect(pub.pile.slice(0, 3)).toEqual([null, null, null]);
    expect(pub.pile[3]).not.toBeNull();
    expect(pub.handCounts).toEqual([4, 4]);
    expect(A.privateView(s, 0)).toEqual(s.hands[0]);
  });

  it('sira disi ya da elde olmayan kart reddedilir', () => {
    const s = A.init({ players: 2, teams: false, target: 101 }, seeded(2));
    const turn = A.turnOf(s)!;
    const other = 1 - turn;
    expect(() => A.act(s, other, { type: 'play', cardId: s.hands[other][0].id }, seeded(1))).toThrow(GameRuleError);
    expect(() => A.act(s, turn, { type: 'play', cardId: 'XX' }, seeded(1))).toThrow(GameRuleError);
  });

  it('botlarla sunucu akisi oyun sonuna kadar gider (el aralari otomatik)', () => {
    const rng = seeded(9);
    let s = A.init({ players: 4, teams: true, target: 101 }, rng);
    let prev = null;
    let guard = 0;
    while (!A.isOver(s)) {
      const turn = A.turnOf(s);
      const next = turn === null ? A.autoAdvance(s, rng)! : A.act(s, turn, A.botAction(s, turn, rng), rng);
      const pub = A.publicView(next, s) as PistiPublic;
      if (pub.lastEvent?.takenVisible) for (const c of pub.lastEvent.takenVisible) expect(c).not.toBeNull();
      prev = s;
      s = next;
      if (++guard > 5000) throw new Error('bitmedi');
    }
    expect(prev).not.toBeNull();
    expect((A.publicView(s, prev) as PistiPublic).winnerSide).not.toBeNull();
    expect(A.winners(s).length).toBeGreaterThan(0);
  });
});
