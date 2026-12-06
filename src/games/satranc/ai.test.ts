import { describe, expect, it } from 'vitest';
import { bestMove } from './ai';
import { Game } from './engine';

const seeded = (seed: number) => {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0), s / 0x1_0000_0000);
};

describe('Satranc yapay zekasi', () => {
  it('bir hamlede mati bulur (orta ve zor)', () => {
    // Beyaz: Qh5xf7#
    const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
    expect(bestMove(fen, 'normal', seeded(1))!.uci).toBe('h5f7');
    expect(bestMove(fen, 'hard', seeded(1))!.uci).toBe('h5f7');
  });
  it('bedava vezirini kaptirmaz / bedava vezini alir', () => {
    // siyah vezir d4'te korumasiz, beyaz at alabilir
    const fen = 'rnb1kbnr/pppp1ppp/8/4p3/3q4/2N2N2/PPPPPPPP/R1BQKB1R w KQkq - 0 4';
    expect(bestMove(fen, 'normal', seeded(2))!.uci).toBe('f3d4');
  });
  it('iki hamlede mat (zor)', () => {
    // Kale merdiveni: 1.Ra7 ... 2.Rb8#
    const fen = '6k1/8/8/8/8/8/R7/1R4K1 w - - 0 1';
    const r = bestMove(fen, 'hard', seeded(3))!;
    const g = new Game(fen);
    g.play(r.uci);
    expect(r.score).toBeGreaterThan(90000);
  });
  it('her seviye gecerli hamle uretir; tek kurtulus varsa onu oynar', () => {
    const g = new Game();
    for (const lv of ['easy', 'normal', 'hard'] as const) {
      const r = bestMove(g.pos.fen(), lv, seeded(4))!;
      expect(g.legal().some((m) => `${'abcdefgh'[m.from & 7]}${(m.from >> 3) + 1}` === r.uci.slice(0, 2))).toBe(true);
    }
    expect(new Game('k7/8/8/8/8/8/1r6/K6r w - - 0 1').legal().length).toBe(1);
    expect(bestMove('k7/8/8/8/8/8/1r6/K6r w - - 0 1', 'hard')!.uci).toBe('a1b2');
    expect(bestMove('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'hard')).toBeNull();
  });
  it('bota karsi bota tam oyun hatasiz biter ya da surer', () => {
    const g = new Game();
    const rng = seeded(7);
    for (let i = 0; i < 60 && !g.status().over; i++) {
      const r = bestMove(g.pos.fen(), i % 2 ? 'easy' : 'normal', rng)!;
      expect(g.play(r.uci)).not.toBeNull();
    }
  }, 120_000);
});
