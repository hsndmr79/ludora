import { describe, expect, it } from 'vitest';
import { outcome } from './useGameSounds';

describe('oyun sonu sesi: kim kazandi', () => {
  it('oyun surerken sonuc yok', () => expect(outcome('batak', { phase: 'play', winner: null }, 0)).toBeNull());
  it('kazanan ve kaybeden ayrilir', () => {
    const s = { phase: 'gameOver', winner: 2 };
    expect(outcome('batak', s, 2)).toBe(true);
    expect(outcome('poker', s, 0)).toBe(false);
  });
  it('esli pisti ve esli 101: takim arkadasi da kazanir', () => {
    expect(outcome('pisti', { phase: 'gameOver', winnerSide: 1, config: { players: 4, teams: true } }, 3)).toBe(true);
    expect(outcome('okey101', { phase: 'gameOver', winner: 0, config: { teams: true } }, 2)).toBe(true);
    expect(outcome('okey101', { phase: 'gameOver', winner: 0, config: { teams: false } }, 2)).toBe(false);
  });
  it('ara elde elin kazanani, deste bittiyse sonuc yok', () => {
    expect(outcome('okey', { phase: 'handOver', winner: null, result: { winner: 1 } }, 1)).toBe(true);
    expect(outcome('okey', { phase: 'handOver', winner: null, result: { winner: null } }, 1)).toBeNull();
    expect(outcome('tavla', { phase: 'matchOver', lastResult: { winner: 1 } }, 0)).toBe(false);
    expect(outcome('batak', { phase: 'handOver', winner: null }, 0)).toBeNull();
  });
});
