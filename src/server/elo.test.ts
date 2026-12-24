import { describe, expect, it } from 'vitest';
import { eloDeltas, expected, skillTier } from './elo';

describe('elo', () => {
  it('equal players: winner +K/2, loser -K/2', () => {
    expect(eloDeltas([{ rating: 1200, games: 30, win: true }, { rating: 1200, games: 30, win: false }])).toEqual([12, -12]);
  });
  it('upset gives more points', () => {
    const [d] = eloDeltas([{ rating: 1000, games: 30, win: true }, { rating: 1400, games: 30, win: false }]);
    expect(d).toBeGreaterThan(20);
  });
  it('draw: equal players keep their rating, the weaker one gains', () => {
    expect(eloDeltas([{ rating: 1200, games: 30, win: false, draw: true }, { rating: 1200, games: 30, win: false, draw: true }]).map(Math.abs)).toEqual([0, 0]);
    const [weak, strong] = eloDeltas([{ rating: 1000, games: 30, win: false, draw: true }, { rating: 1400, games: 30, win: false, draw: true }]);
    expect(weak).toBeGreaterThan(0);
    expect(strong).toBeLessThan(0);
  });
  it('teammates are not opponents', () => {
    const d = eloDeltas([
      { rating: 1200, games: 30, win: true, team: 0 },
      { rating: 1200, games: 30, win: false, team: 1 },
      { rating: 1200, games: 30, win: true, team: 0 },
      { rating: 1200, games: 30, win: false, team: 1 },
    ]);
    expect(d).toEqual([12, -12, 12, -12]);
  });
  it('expected is symmetric', () => {
    expect(expected(1300, 1200) + expected(1200, 1300)).toBeCloseTo(1);
  });
  it('tiers', () => {
    expect(skillTier(1200)).toBe('kalfa');
    expect(skillTier(900)).toBe('cirak');
    expect(skillTier(1700)).toBe('efsane');
  });
});
