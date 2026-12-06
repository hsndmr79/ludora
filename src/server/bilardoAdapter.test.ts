import { describe, expect, it } from 'vitest';
import type { Rng } from '../games/cards';
import { bilardoAdapter as A } from './bilardoAdapter';
import { GameRuleError } from './adapter';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

describe('Bilardo sunucu adaptoru', () => {
  it('sira disi ve gecersiz atis reddedilir', () => {
    const s = A.init({}, seeded(3));
    const other = 1 - s.turn;
    expect(() => A.act(s, other, { type: 'shoot', dx: 1, dy: 0, power: 0.5 }, seeded(1))).toThrow(GameRuleError);
    expect(() => A.act(s, s.turn, { type: 'shoot', dx: 0, dy: 0, power: 0.5 }, seeded(1))).toThrow(GameRuleError);
    expect(() => A.act(s, s.turn, { type: 'shoot', dx: NaN, dy: 1, power: 0.5 }, seeded(1))).toThrow(GameRuleError);
    // acista beyaz sadece cizginin gerisine konabilir
    expect(() => A.act(s, s.turn, { type: 'shoot', dx: 1, dy: 0, power: 0.5, place: { x: 200, y: 60 } }, seeded(1))).toThrow(GameRuleError);
  });

  it('atis bilgisi istemcinin canlandirmasi icin saklanir', () => {
    const s = A.init({}, seeded(5));
    const n = A.act(s, s.turn, { type: 'shoot', dx: 1, dy: 0, power: 0.9 }, seeded(1));
    expect(n.shot?.seq).toBe(1);
    expect(n.shot?.shooter).toBe(s.turn);
    expect(n.shot?.before.balls.length).toBe(16);
    expect(n.shot!.ms).toBeGreaterThan(0);
    expect(n.shotNo).toBe(1);
  });

  it('botlarla mac sonuna kadar gider', () => {
    const rng = seeded(21);
    let s = A.init({}, rng);
    let guard = 0;
    while (!A.isOver(s)) {
      const turn = A.turnOf(s)!;
      s = A.act(s, turn, A.botAction(s, turn, rng), rng);
      if (++guard > 400) throw new Error('bitmedi');
    }
    expect(A.winners(s).length).toBe(1);
  }, 120_000);
});
