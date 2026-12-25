import { describe, expect, it } from 'vitest';
import { canClaim, emptyPass, passFor, PASS_TIERS } from './pass';

describe('season pass', () => {
  it('tiers are increasing', () => {
    for (let i = 1; i < PASS_TIERS.length; i++) expect(PASS_TIERS[i].need).toBeGreaterThan(PASS_TIERS[i - 1].need);
  });
  it('resets on new season', () => {
    expect(passFor({ season: '2026-11', gold: true, free: [0], goldClaimed: [], rev: 3 }, '2026-12')).toEqual(emptyPass('2026-12'));
  });
  it('gold track gives no chips; empty tiers cannot be claimed', () => {
    expect(PASS_TIERS.every((x) => !x.gold.chips)).toBe(true);
    expect(PASS_TIERS.every((x) => (x.free.chips ?? 0) > 0)).toBe(true);
    expect(canClaim({ ...emptyPass('2026-12'), gold: true }, 999, 1, 'gold')).toBe('empty');
  });
  it('claim rules', () => {
    const p = emptyPass('2026-12');
    expect(canClaim(p, 0, 0, 'free')).toBe('locked');
    expect(canClaim(p, 1, 0, 'free')).toBeNull();
    expect(canClaim(p, 1, 0, 'gold')).toBe('noGold');
    expect(canClaim({ ...p, gold: true }, 1, 0, 'gold')).toBeNull();
    expect(canClaim({ ...p, free: [0] }, 1, 0, 'free')).toBe('claimed');
    expect(canClaim(p, 999, 99, 'free')).toBe('tier');
  });
});
