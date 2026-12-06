import { describe, expect, it } from 'vitest';
import { colorOf, drawLightning, MULTIPLIERS, settle, SPOTS, WHEEL } from './engine';

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

describe('Carpan Rulet motoru', () => {
  it('cark 37 farkli sayi, renkler dogru', () => {
    expect(new Set(WHEEL).size).toBe(37);
    expect(colorOf(0)).toBe('green');
    expect(colorOf(1)).toBe('red');
    expect(colorOf(2)).toBe('black');
    expect(colorOf(36)).toBe('red');
  });

  it('bahis yerleri: sayilar ve adetler', () => {
    const count = (k: string) => [...SPOTS.values()].filter((s) => s.kind === k).length;
    expect(count('straight')).toBe(37);
    expect(count('split')).toBe(24 + 33 + 3); // yatay + dikey + sifirli
    expect(count('street')).toBe(12 + 2);
    expect(count('corner')).toBe(22 + 1);
    expect(count('line')).toBe(11);
    expect(SPOTS.get('c:5')!.nums).toEqual([5, 6, 8, 9]);
    expect(SPOTS.get('l:0')!.nums).toEqual([1, 2, 3, 4, 5, 6]);
    expect(SPOTS.get('col:1')!.nums).toContain(34);
    expect(SPOTS.get('s:3-4')).toBeUndefined(); // satir sonu yan yana degil
    for (const k of ['red', 'black', 'odd', 'even', 'low', 'high']) expect(SPOTS.get(k)!.nums.length).toBe(18);
  });

  it('tek sayi simseksiz 29:1, simsekli carpan kadar', () => {
    let r = settle({ 'n:17': 10 }, 17, []);
    expect(r.returned).toBe(300);
    expect(r.net).toBe(290);
    r = settle({ 'n:17': 10 }, 17, [{ num: 17, mult: 100 }]);
    expect(r.bets[0]!.lightning).toBe(true);
    expect(r.returned).toBe(1010);
    expect(r.net).toBe(1000);
    // simsek baska sayida: normal oran
    r = settle({ 'n:17': 10 }, 17, [{ num: 5, mult: 500 }]);
    expect(r.returned).toBe(300);
  });

  it('simsek ic/dis diger bahisleri etkilemez', () => {
    const L = [{ num: 17, mult: 500 }];
    expect(settle({ 's:17-20': 10 }, 17, L).returned).toBe(180);
    expect(settle({ 'st:5': 10 }, 17, L).returned).toBe(120);
    expect(settle({ 'c:16': 10 }, 17, L).returned).toBe(90);
    expect(settle({ 'l:4': 10 }, 17, L).returned).toBe(60);
    expect(settle({ 'dz:2': 10 }, 17, L).returned).toBe(30);
    expect(settle({ 'col:2': 10 }, 17, L).returned).toBe(30);
    expect(settle({ black: 10 }, 17, L).returned).toBe(20);
  });

  it('0 gelince dis bahisler kaybeder, sifirli ic bahisler kazanir', () => {
    const r = settle({ red: 10, black: 10, odd: 10, even: 10, low: 10, high: 10, 'dz:1': 10, 'col:1': 10, 's:0-2': 5, 'c:0': 5, 'st:0-1-2': 5 }, 0, []);
    expect(r.staked).toBe(95);
    expect(r.returned).toBe(5 * 18 + 5 * 9 + 5 * 12);
  });

  it('karma tur: kaybeden ve kazanan bahisler toplami', () => {
    const r = settle({ 'n:7': 5, red: 20, 'dz:3': 10 }, 7, [{ num: 7, mult: 50 }]);
    expect(r.staked).toBe(35);
    expect(r.returned).toBe(5 * 51 + 40);
    expect(r.net).toBe(r.returned - 35);
  });

  it('simsek cekilisi: 1-5 farkli sayi, gecerli carpanlar', () => {
    const rng = seeded(9);
    const counts = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const L = drawLightning(rng);
      counts.add(L.length);
      expect(L.length).toBeGreaterThanOrEqual(1);
      expect(L.length).toBeLessThanOrEqual(5);
      expect(new Set(L.map((l) => l.num)).size).toBe(L.length);
      for (const l of L) {
        expect(l.num).toBeGreaterThanOrEqual(0);
        expect(l.num).toBeLessThanOrEqual(36);
        expect(MULTIPLIERS).toContain(l.mult as (typeof MULTIPLIERS)[number]);
      }
    }
    expect(counts.size).toBe(5);
  });
});
