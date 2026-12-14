import { describe, expect, it } from 'vitest';
import { CHEST_STEPS, chestFor, chestView, openChest } from './playChest';

const MIN = 60_000;

describe('masa sandiklari', () => {
  it('ilk sandik 10 dakika sonra acilir', () => {
    const s = chestFor(null, '2026-12-14', 0);
    expect(s).toEqual({ day: '2026-12-14', idx: 0, readyAt: 10 * MIN });
    expect(openChest(s, 9 * MIN)).toBeNull();
    const r = openChest(s, 10 * MIN)!;
    expect(r.chips).toBe(100);
    expect(r.state).toEqual({ day: '2026-12-14', idx: 1, readyAt: 25 * MIN });
  });

  it('dort sandiktan sonra gun biter', () => {
    let s = chestFor(null, 'd', 0);
    let total = 0;
    let now = 0;
    for (let i = 0; i < CHEST_STEPS.length; i++) {
      now = s.readyAt;
      const r = openChest(s, now)!;
      total += r.chips;
      s = r.state;
    }
    expect(total).toBe(750);
    expect(openChest(s, now + 999 * MIN)).toBeNull();
    expect(chestView(s, now).done).toBe(true);
  });

  it('yeni gun bastan baslar', () => {
    const s = chestFor({ day: 'dun', idx: 4, readyAt: 0 }, 'bugun', 5);
    expect(s).toEqual({ day: 'bugun', idx: 0, readyAt: 5 + 10 * MIN });
  });

  it('bozuk kayit bastan baslar', () => {
    expect(chestFor({ day: 'd', idx: 'x' }, 'd', 0).idx).toBe(0);
  });
});
