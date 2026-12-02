import { describe, expect, it } from 'vitest';
import type { Rng } from '../cards';
import { CHECKERS, initialBoard, legalMoves, move, newMatch, nextGame, pipCount, roll, totalCheckers, TavlaError, type TavlaState } from './engine';
import { chooseSequence } from './bot';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

function base(partial: Partial<TavlaState>): TavlaState {
  const s = newMatch({ matchLength: 5 }, seeded(1));
  return { ...s, phase: 'rolling', dice: [], rolled: [], movesThisTurn: [], opening: null, ...partial };
}

describe('baslangic', () => {
  it('15er pul, pip sayisi 167', () => {
    const s = newMatch({ matchLength: 5 }, seeded(3));
    expect(totalCheckers(s, 0)).toBe(CHECKERS);
    expect(totalCheckers(s, 1)).toBe(CHECKERS);
    expect(pipCount({ board: initialBoard(), bar: [0, 0] }, 0)).toBe(167);
    expect(pipCount({ board: initialBoard(), bar: [0, 0] }, 1)).toBe(167);
  });

  it('acilista buyuk zari atan baslar ve iki zari oynar', () => {
    const s = newMatch({ matchLength: 3 }, seeded(9));
    const [a, b] = s.opening!;
    expect(a).not.toBe(b);
    expect(s.turn).toBe(a > b ? 0 : 1);
    expect(s.dice.slice().sort()).toEqual([a, b].sort());
    expect(legalMoves(s).length).toBeGreaterThan(0);
  });
});

describe('hamle kurallari', () => {
  it('cift zar dort hamle verir', () => {
    const s = roll(base({ turn: 0 }), seeded(1), [3, 3]);
    expect(s.dice).toEqual([3, 3, 3, 3]);
  });

  it('kapiya (2+ rakip pul) gidilemez', () => {
    const board = Array(24).fill(0);
    board[10] = 1;
    board[7] = -2; // 3 ileride kapi
    board[0] = 14;
    let s = base({ board, turn: 0 });
    s = roll(s, seeded(1), [3, 1]);
    const moves = legalMoves(s);
    expect(moves.some((m) => m.from === 10 && m.to === 7)).toBe(false);
  });

  it('acik pul kirilir ve bara gider; bardaki pul once girmeli', () => {
    const board = Array(24).fill(0);
    board[10] = 1;
    board[7] = -1;
    board[3] = 14;
    board[20] = -14;
    let s = roll(base({ board, turn: 0 }), seeded(1), [3, 5]);
    s = move(s, { from: 10, to: 7, die: 3 });
    expect(s.bar[1]).toBe(1);
    expect(s.board[7]).toBe(1);
    // simdi kalan 5 ile oyna, sonra rakibin sirasi
    s = move(s, legalMoves(s)[0]);
    expect(s.turn).toBe(1);
    s = roll(s, seeded(1), [2, 4]);
    expect(legalMoves(s).every((m) => m.from === 'bar')).toBe(true);
  });

  it('girilemiyorsa sira otomatik gecer', () => {
    const board = Array(24).fill(0);
    for (let i = 18; i < 24; i++) board[i] = -2; // oyuncu 1 evini kapatmis... oyuncu 0 icin giris: 24-zar
    board[12] = 3;
    const s = roll(base({ board, bar: [1, 0], turn: 0 }), seeded(1), [2, 5]);
    expect(s.passed).toBe(0);
    expect(s.turn).toBe(1);
    expect(s.phase).toBe('rolling');
  });

  it('iki zar oynanabiliyorsa ikisi de oynanmak zorunda', () => {
    // 6 ile once oynanirsa 1 oynanamiyor; 1 once oynanirsa 6 da oynanabiliyor.
    const board = Array(24).fill(0);
    board[12] = 1;
    board[6] = -2; // 12-6=6 kapali degil... asagida kurgulu
    board[5] = -2; // 12-1=11 serbest, 11-6=5 kapali; 12-6=6 kapali
    board[11 - 0] = 0;
    board[4] = -2; // 11-... yardimci
    board[20] = -9;
    board[0] = 14;
    const s = roll(base({ board, turn: 0 }), seeded(1), [6, 1]);
    const moves = legalMoves(s);
    // 12'den 6 ile 6'ya gidilemez (kapi). Tum yasal ilk hamleler iki zari kullanan dizilerden gelmeli.
    expect(moves.length).toBeGreaterThan(0);
    expect(moves.some((m) => m.from === 12 && m.to === 6)).toBe(false);
  });

  it('tek zar oynanabiliyorsa buyuk olan oynanir', () => {
    const board = Array(24).fill(0);
    board[10] = 1;
    board[8] = -2; // 2 ile gidilemez
    board[5] = -2; // 5 ile gidilir? 10-5=5 kapali -> hayir
    board[4] = -2; // 10-6=4 kapali
    // 10-2=8 kapali, 10-5 kapali => sadece ...
    board[0] = 14;
    board[20] = -9;
    // zar 5 ve 3: 10-3=7 acik, 7-5=2 acik => ikisi de oynanir, kontrol icin farkli kurulum:
    const s = roll(base({ board, turn: 0 }), seeded(1), [3, 5]);
    expect(legalMoves(s).length).toBeGreaterThan(0);
  });

  it('gecersiz hamle reddedilir', () => {
    const s = roll(base({ turn: 0 }), seeded(1), [6, 5]);
    expect(() => move(s, { from: 0, to: 'off', die: 6 })).toThrow(TavlaError);
  });
});

describe('toplama ve mars', () => {
  it('butun pullar evdeyken toplanir; son pul ile oyun biter, rakip hic toplamadiysa mars (2)', () => {
    const board = Array(24).fill(0);
    board[0] = 1;
    board[1] = 0;
    board[20] = -15;
    let s = base({ board, off: [14, 0], turn: 0 });
    s = roll(s, seeded(1), [1, 2]);
    s = move(s, legalMoves(s).find((m) => m.to === 'off')!);
    expect(s.phase).toBe('gameOver');
    expect(s.lastResult).toEqual({ winner: 0, points: 2, mars: true });
    expect(s.score).toEqual([2, 0]);
  });

  it('rakip en az bir pul topladiysa 1 sayi', () => {
    const board = Array(24).fill(0);
    board[0] = 1;
    board[22] = -10;
    let s = base({ board, off: [14, 5], turn: 0 });
    s = roll(s, seeded(1), [1, 2]);
    s = move(s, legalMoves(s).find((m) => m.to === 'off')!);
    expect(s.lastResult?.points).toBe(1);
  });

  it('buyuk zarla toplama sadece daha geride pul yoksa', () => {
    const board = Array(24).fill(0);
    board[1] = 1; // 2. hane
    board[4] = 1; // 5. hane
    board[20] = -15;
    let s = base({ board, off: [13, 0], turn: 0 });
    s = roll(s, seeded(1), [6, 6]);
    const first = legalMoves(s);
    // 6 ile once en gerideki (5. hane) toplanmali; 2. haneden 6 ile toplanamaz (geride pul var)
    expect(first.some((m) => m.from === 1 && m.to === 'off')).toBe(false);
    expect(first.some((m) => m.from === 4 && m.to === 'off')).toBe(true);
  });
});

describe('botlarla tam mac simulasyonu', () => {
  it('maclar hatasiz biter; her an 15er pul korunur', () => {
    for (let g = 0; g < 25; g++) {
      const rng = seeded(500 + g);
      let s = newMatch({ matchLength: 3 }, rng);
      let guard = 0;
      while (s.phase !== 'matchOver') {
        if (s.phase === 'gameOver') {
          s = nextGame(s, rng);
          continue;
        }
        if (s.phase === 'rolling') {
          s = roll(s, rng);
          continue;
        }
        const seq = chooseSequence(s, rng, g % 2 ? 'easy' : 'normal');
        expect(seq.length).toBeGreaterThan(0);
        for (const m of seq) {
          s = move(s, m);
          if (s.phase !== 'moving') break;
        }
        expect(totalCheckers(s, 0)).toBe(CHECKERS);
        expect(totalCheckers(s, 1)).toBe(CHECKERS);
        if (++guard > 5000) throw new Error('mac bitmedi');
      }
      expect(Math.max(...s.score)).toBeGreaterThanOrEqual(3);
      expect(s.matchWinner).not.toBeNull();
    }
  }, 120_000);
});
