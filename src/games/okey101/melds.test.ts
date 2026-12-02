import { describe, expect, it } from 'vitest';
import type { Color, Tile } from '../okey/tiles';
import { okeyOf } from '../okey/tiles';
import { canAttach, isPair, penaltyValue, validateMeld } from './melds';

let uid = 0;
const T = (color: Color, num: number): Tile => ({ id: `t${uid++}`, color, num });
const FAKE = (): Tile => ({ id: `f${uid++}`, color: 0, num: 0, fake: true });
const OKEY = okeyOf({ color: 0, num: 4 }); // okey = kirmizi 5
const J = () => T(0, 5);

describe('101 per dogrulama', () => {
  it('seri ve degeri', () => {
    expect(validateMeld([T(2, 3), T(2, 4), T(2, 5)], OKEY)).toMatchObject({ kind: 'run', points: 12 });
  });
  it('okey seride yerini aldigi sayi kadar deger katar', () => {
    const m = validateMeld([T(2, 10), J(), T(2, 12), T(2, 13)], OKEY);
    expect(m?.points).toBe(10 + 11 + 12 + 13);
  });
  it('101de 12-13-1 ve 13-1-2 gecersiz; 1-2-3 gecerli', () => {
    expect(validateMeld([T(1, 12), T(1, 13), T(1, 1)], OKEY)).toBeNull();
    expect(validateMeld([T(1, 1), T(1, 2), T(1, 3)], OKEY)?.points).toBe(6);
    expect(validateMeld([T(1, 13), T(1, 1), T(1, 2)], OKEY)).toBeNull();
  });
  it('sira onemli: bozuk siradaki seri gecersiz', () => {
    expect(validateMeld([T(2, 5), T(2, 3), T(2, 4)], OKEY)).toBeNull();
  });
  it('grup: ayni sayi farkli renk; okeyle 4lu', () => {
    expect(validateMeld([T(0, 9), T(1, 9), T(2, 9)], OKEY)?.points).toBe(27);
    expect(validateMeld([T(0, 9), T(1, 9), J(), T(3, 9)], OKEY)?.points).toBe(36);
    expect(validateMeld([T(0, 9), T(0, 9), T(2, 9)], OKEY)).toBeNull();
  });
  it('sahte okey okeyin degerini alir', () => {
    // sahte okey = kirmizi 5
    expect(validateMeld([T(0, 4), FAKE(), T(0, 6)], OKEY)?.points).toBe(15);
  });
  it('isleme: serinin basina/sonuna, gruba', () => {
    const run = [T(3, 6), T(3, 7), T(3, 8)];
    expect(canAttach(run, T(3, 9), OKEY)).toBe('end');
    expect(canAttach(run, T(3, 5), OKEY)).toBe('start');
    expect(canAttach(run, T(2, 9), OKEY)).toBeNull();
    expect(canAttach([T(0, 2), T(1, 2), T(2, 2)], T(3, 2), OKEY)).toBe('end');
  });
  it('cift ve ceza degeri', () => {
    expect(isPair(T(1, 7), T(1, 7), OKEY)).toBe(true);
    expect(isPair(T(1, 7), J(), OKEY)).toBe(true);
    expect(isPair(T(1, 7), T(2, 7), OKEY)).toBe(false);
    expect(penaltyValue(J(), OKEY)).toBe(101);
    expect(penaltyValue(T(1, 12), OKEY)).toBe(12);
  });
});
