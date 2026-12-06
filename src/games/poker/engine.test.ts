import { describe, expect, it } from 'vitest';
import type { Card, Rank, Rng, Suit } from '../cards';
import { bestHand } from './hand';
import { act, DEFAULT_POKER, legalOf, newGame, nextHand, pot, type PokerState } from './engine';
import { chooseAction, equity } from './bot';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}
const C = (x: string): Card => {
  const suit = x.slice(-1) as Suit;
  const rank = x.slice(0, -1) as Rank;
  return { id: rank + suit, rank, suit };
};
const H = (...xs: string[]) => xs.map(C);

describe('el siralamasi', () => {
  it('kategoriler dogru bulunur', () => {
    expect(bestHand(H('AS', 'KS', 'QS', 'JS', '10S', '2D', '3C')).name).toBe('royal');
    expect(bestHand(H('9H', '8H', '7H', '6H', '5H', 'AD', 'AC')).name).toBe('straightFlush');
    expect(bestHand(H('9H', '9D', '9S', '9C', '5H', 'AD', '2C')).name).toBe('quads');
    expect(bestHand(H('9H', '9D', '9S', '5C', '5H', 'AD', '2C')).name).toBe('full');
    expect(bestHand(H('2H', '9H', 'JH', '5H', 'KH', 'AD', '2C')).name).toBe('flush');
    expect(bestHand(H('AH', '2D', '3S', '4C', '5H', 'KD', 'QC')).name).toBe('straight');
    expect(bestHand(H('7H', '7D', '7S', '4C', '5H', 'KD', 'QC')).name).toBe('trips');
    expect(bestHand(H('7H', '7D', '4S', '4C', '5H', 'KD', 'QC')).name).toBe('twoPair');
    expect(bestHand(H('7H', '7D', '2S', '4C', '9H', 'KD', 'QC')).name).toBe('pair');
    expect(bestHand(H('7H', '3D', '2S', '4C', '9H', 'KD', 'QC')).name).toBe('high');
  });
  it('karsilastirma: kicker ve kentler', () => {
    const a = bestHand(H('AH', 'AD', 'KS', '4C', '9H', '2D', '3C')).score;
    const b = bestHand(H('AS', 'AC', 'QS', '4D', '9D', '2S', '3H')).score;
    expect(a).toBeGreaterThan(b);
    const wheel = bestHand(H('AH', '2D', '3S', '4C', '5H')).score;
    const six = bestHand(H('6H', '2D', '3S', '4C', '5H')).score;
    expect(six).toBeGreaterThan(wheel);
    expect(bestHand(H('KH', 'KD', '7S', '7C', '2H')).score).toBeGreaterThan(bestHand(H('QH', 'QD', 'JS', 'JC', 'AH')).score);
  });
});

describe('bahis kurallari', () => {
  it('korlar konur, el oncesi ilk konusan BB solu; herkes pas gecerse BB alir', () => {
    let s = newGame({ ...DEFAULT_POKER, players: 4 }, seeded(1));
    expect(s.dealer).toBe(0);
    expect([s.sbSeat, s.bbSeat]).toEqual([1, 2]);
    expect(pot(s)).toBe(30);
    expect(s.turn).toBe(3);
    s = act(s, 3, 'fold');
    s = act(s, 0, 'fold');
    s = act(s, 1, 'fold');
    expect(s.phase).toBe('handOver');
    expect(s.stacks[2]).toBe(2000 + 10);
  });

  it('artirma kurallari: en az bir onceki artirim kadar', () => {
    let s = newGame({ ...DEFAULT_POKER, players: 4 }, seeded(2));
    expect(legalOf(s, 3).minTo).toBe(40);
    expect(() => act(s, 3, 'raise', 30)).toThrow();
    s = act(s, 3, 'raise', 60);
    expect(legalOf(s, 0).minTo).toBe(100);
    s = act(s, 0, 'call');
    s = act(s, 1, 'fold');
    s = act(s, 2, 'call');
    expect(s.street).toBe('flop');
    expect(s.board).toHaveLength(3);
    expect(pot(s)).toBe(190);
  });

  it('yan pot: kisa all-in sadece kendi katkisi kadar kazanabilir', () => {
    const base = newGame({ ...DEFAULT_POKER, players: 3 }, seeded(3));
    // Koltuk 0 en iyi el ama sadece 100 cipi var
    let s: PokerState = {
      ...base,
      stacks: [100, 1000, 1000].map((v, i) => v - base.committed[i]),
      hole: [H('AS', 'AD'), H('KS', 'KD'), H('2C', '7H')],
      deck: [...H('3D', '4D', '8C', '9S', 'JD', 'QH', '5S', '6S'), ...base.deck.filter((c) => !['AS', 'AD', 'KS', 'KD', '2C', '7H', '3D', '4D', '8C', '9S', 'JD', 'QH', '5S', '6S'].includes(c.id))].reverse(),
    };
    // Sira: dealer 0, SB 1, BB 2 -> ilk konusan 0
    expect(s.turn).toBe(0);
    s = act(s, 0, 'allin');
    s = act(s, 1, 'raise', 300);
    s = act(s, 2, 'call');
    // Flop..river: 1 ve 2 kontrol
    while (s.phase === 'betting') s = act(s, s.turn, 'check');
    const r = s.result!;
    expect(r.showdown).toBe(true);
    expect(r.pots[0].winners).toEqual([0]);
    expect(r.pots[0].amount).toBe(300);
    expect(r.pots[1].winners).toEqual([1]);
    expect(r.pots[1].amount).toBe(400);
    expect(s.stacks.reduce((a, b) => a + b, 0)).toBe(2100);
  });
});

describe('bot', () => {
  it('equity: As cifti zayif elden guclu', () => {
    const rng = seeded(9);
    expect(equity(H('AS', 'AD'), [], 1, rng, 300)).toBeGreaterThan(0.75);
    expect(equity(H('2S', '7D'), [], 1, rng, 300)).toBeLessThan(0.45);
  });
  it('botlarla tam oyun: cip korunur, oyun biter', () => {
    for (const players of [4, 6]) {
      const rng = seeded(40 + players);
      let s = newGame({ ...DEFAULT_POKER, players, maxHands: 25 }, rng);
      const total = players * 2000;
      let guard = 0;
      while (s.phase !== 'gameOver') {
        if (s.phase === 'handOver') {
          expect(s.stacks.reduce((a, b) => a + b, 0)).toBe(total);
          s = nextHand(s, rng);
          continue;
        }
        const m = chooseAction(s, s.turn, rng);
        s = act(s, s.turn, m.type, m.amount);
        expect(s.stacks.reduce((a, b) => a + b, 0) + pot(s) * (s.phase === 'betting' ? 1 : 0)).toBe(total);
        if (++guard > 20000) throw new Error('bitmedi');
      }
      expect(s.winner).not.toBeNull();
    }
  }, 120_000);
});
