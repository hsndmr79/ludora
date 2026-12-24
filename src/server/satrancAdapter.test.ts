import { describe, expect, it } from 'vitest';
import type { Rng } from '../games/cards';
import { satrancAdapter as A } from './satrancAdapter';
import { GameRuleError } from './adapter';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

describe('Satranc sunucu adaptoru', () => {
  it('beyaz baslar, sira disi ve kuralsiz hamle reddedilir', () => {
    const s = A.init({}, seeded(1));
    const w = s.white;
    expect(A.turnOf(s)).toBe(w);
    expect(() => A.act(s, 1 - w, { type: 'move', uci: 'e7e5' }, seeded(1))).toThrow(GameRuleError);
    expect(() => A.act(s, w, { type: 'move', uci: 'e2e5' }, seeded(1))).toThrow(GameRuleError);
    const n = A.act(s, w, { type: 'move', uci: 'e2e4' }, seeded(1));
    expect(n.san).toEqual(['e4']);
    expect(n.last).toEqual({ from: 'e2', to: 'e4' });
    expect(A.turnOf(n)).toBe(1 - w);
  });

  it('coban mati: kazanan beyaz koltuk', () => {
    let s = A.init({}, seeded(2));
    const w = s.white;
    const seq = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'];
    seq.forEach((u, i) => (s = A.act(s, i % 2 === 0 ? w : 1 - w, { type: 'move', uci: u }, seeded(1))));
    expect(A.isOver(s)).toBe(true);
    expect(s.result?.reason).toBe('checkmate');
    expect(A.winners(s)).toEqual([w]);
    expect(A.turnOf(s)).toBeNull();
  });

  it('terk eden kaybeder (sira onda olmasa da)', () => {
    const s = A.init({}, seeded(3));
    const n = A.act(s, 1 - s.white, { type: 'resign' }, seeded(1));
    expect(A.winners(n)).toEqual([s.white]);
  });

  it('pat: berabere sayilir, kazanan yoktur', () => {
    let s = A.init({}, seeded(5));
    const seq = 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6'.split(' ');
    for (const u of seq) {
      expect(A.isDraw!(s)).toBe(false);
      s = A.act(s, A.turnOf(s)!, { type: 'move', uci: u }, seeded(1));
    }
    expect(s.result).toEqual({ winner: null, reason: 'stalemate' });
    expect(A.winners(s)).toEqual([]);
    expect(A.isDraw!(s)).toBe(true);
  });

  it('botlar kisa sure icinde gecerli hamle yapar', () => {
    let s = A.init({}, seeded(4));
    for (let i = 0; i < 6 && !A.isOver(s); i++) {
      const t = A.turnOf(s)!;
      const t0 = performance.now();
      s = A.act(s, t, A.botAction(s, t, seeded(i), i % 2 ? 'easy' : 'normal'), seeded(1));
      expect(performance.now() - t0).toBeLessThan(1500);
    }
    expect(s.moves.length).toBe(6);
  });
});
