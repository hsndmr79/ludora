import { describe, expect, it } from 'vitest';
import type { Rng } from '../games/cards';
import { RULET_POINTS, ruletAdapter as A } from './ruletAdapter';
import { GameRuleError } from './adapter';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

describe('Carpan Rulet sunucu adaptoru', () => {
  it('ayarlar guvenli hale gelir', () => {
    expect(A.normalizeConfig({ players: 9, rounds: 3 })).toEqual({ players: 4, rounds: 10 });
    expect(A.seatsFor(A.normalizeConfig({ players: 2, rounds: 5 }))).toBe(2);
  });

  it('gecersiz bahis reddedilir, herkes hazir olunca tur sonuclanir', () => {
    const s = A.init({ players: 2, rounds: 5 }, seeded(1));
    expect(A.turnOf(s)).toBe(0);
    expect(() => A.act(s, 0, { type: 'bet', bets: { nope: 5 } }, seeded(1))).toThrow(GameRuleError);
    expect(() => A.act(s, 0, { type: 'bet', bets: { red: -5 } }, seeded(1))).toThrow(GameRuleError);
    expect(() => A.act(s, 0, { type: 'bet', bets: { red: 600 } }, seeded(1))).toThrow(GameRuleError);
    // sirasi gelmeyen de bahsini koyabilir
    const a = A.act(s, 1, { type: 'bet', bets: { red: 100 } }, seeded(1));
    expect(A.turnOf(a)).toBe(0);
    expect(() => A.act(a, 1, { type: 'bet', bets: {} }, seeded(1))).toThrow(GameRuleError);
    const b = A.act(a, 0, { type: 'bet', bets: {} }, seeded(1));
    expect(b.phase).toBe('result');
    expect(A.turnOf(b)).toBeNull();
    const r = b.last!;
    expect(r.lightning.length).toBeGreaterThanOrEqual(1);
    expect(b.points[0]).toBe(RULET_POINTS);
    expect(b.points[1]).toBe(RULET_POINTS + r.seats[1]!.net);
    expect(b.history).toEqual([r.number]);
    const c = A.autoAdvance(b, seeded(1))!;
    expect(c.round).toBe(2);
    expect(c.phase).toBe('bet');
  });

  it('botlarla mac biter, en cok puani olan kazanir', () => {
    const rng = seeded(7);
    let s = A.init({ players: 4, rounds: 5 }, rng);
    let guard = 0;
    while (!A.isOver(s) && guard++ < 200) {
      const t = A.turnOf(s);
      s = t === null ? A.autoAdvance(s, rng)! : A.act(s, t, A.botAction(s, t, rng), rng);
    }
    expect(A.isOver(s)).toBe(true);
    expect(s.round).toBe(5);
    const w = A.winners(s);
    const best = Math.max(...s.points);
    for (const i of w) expect(s.points[i]).toBe(best);
  });

  it('kimse bahis koymazsa herkes esit biter: berabere, kazanan yok', () => {
    let s = A.init({ players: 2, rounds: 5 }, seeded(3));
    for (let i = 0; i < 40 && !A.isOver(s); i++) {
      if (s.phase === 'bet') s = A.act(A.act(s, 0, { type: 'bet', bets: {} }, seeded(i)), 1, { type: 'bet', bets: {} }, seeded(i));
      else s = A.autoAdvance(s, seeded(i))!;
    }
    expect(A.isOver(s)).toBe(true);
    expect(A.isDraw!(s)).toBe(true);
    expect(A.winners(s)).toEqual([]);
  });
});
