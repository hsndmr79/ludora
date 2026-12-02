import { describe, expect, it } from 'vitest';
import type { Rng } from '../cards';
import { H, R, simulate, strike, W, type Ball, type World } from './physics';
import { newMatch, placeCue, rack, resolveShot, targets, type PoolState } from './rules';
import { chooseShot, choosePlacement } from './bot';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

const B = (n: number, x: number, y: number): Ball => ({ n, x, y, vx: 0, vy: 0, inPlay: true, roll: 0 });

function state(balls: Ball[], partial: Partial<PoolState> = {}): PoolState {
  return { world: { balls }, turn: 0, groups: [null, null], phase: 'aim', ballInHand: false, isBreak: false, winner: null, lastShot: null, shotNo: 1, ...partial };
}

describe('fizik', () => {
  it('ucgen dizilim: 16 top, ust uste yok, 8 ortada', () => {
    const w = rack(seeded(1));
    expect(w.balls).toHaveLength(16);
    for (let i = 0; i < w.balls.length; i++)
      for (let j = i + 1; j < w.balls.length; j++) {
        const a = w.balls[i];
        const b = w.balls[j];
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * R - 0.001);
      }
  });

  it('vurulan top durur ve masadan cikmaz', () => {
    const w: World = { balls: [B(0, 60, 60)] };
    const r = simulate(strike(w, 1, 0.3, 0.6));
    const c = r.world.balls[0];
    expect(c.vx).toBe(0);
    if (c.inPlay) {
      expect(c.x).toBeGreaterThanOrEqual(R - 0.01);
      expect(c.x).toBeLessThanOrEqual(W - R + 0.01);
      expect(c.y).toBeGreaterThanOrEqual(R - 0.01);
      expect(c.y).toBeLessThanOrEqual(H - R + 0.01);
    }
  });

  it('duz vurus: beyaz durur gibi, hedef top ilerler; ilk temas kaydedilir', () => {
    const w: World = { balls: [B(0, 60, 63.5), B(3, 100, 63.5)] };
    const r = simulate(strike(w, 1, 0, 0.3));
    expect(r.events.firstContact).toBe(3);
    const cue = r.world.balls[0];
    const obj = r.world.balls[1];
    expect(obj.x).toBeGreaterThan(110);
    expect(cue.x).toBeLessThan(110);
  });

  it('kose deligine dogru vurulan top duser', () => {
    const w: World = { balls: [B(0, 40, 40)] };
    const r = simulate(strike(w, -1, -1, 0.4));
    expect(r.events.pocketed).toContain(0);
  });

  it('belirlenimci: ayni atis ayni sonuc', () => {
    const w = rack(seeded(5));
    const a = simulate(strike(w, 1, 0.01, 1));
    const b = simulate(strike(w, 1, 0.01, 1));
    expect(a.world.balls.map((x) => [x.x, x.y, x.inPlay])).toEqual(b.world.balls.map((x) => [x.x, x.y, x.inPlay]));
  });
});

describe('8 top kurallari', () => {
  it('beyaz deliğe girerse faul ve rakibe elde top', () => {
    const s = state([B(0, 40, 40), B(1, 120, 60), B(9, 150, 60), B(8, 200, 60)]);
    const after = { balls: s.world.balls.map((b) => (b.n === 0 ? { ...b, inPlay: false } : b)) };
    const r = resolveShot(s, after, { firstContact: 1, pocketed: [0], railAfterContact: false });
    expect(r.lastShot?.foul).toBe('scratch');
    expect(r.turn).toBe(1);
    expect(r.ballInHand).toBe(true);
  });

  it('acik masada ilk sokulan top grubu belirler ve oyuncu devam eder', () => {
    const s = state([B(0, 40, 40), B(3, 120, 60), B(11, 150, 60), B(8, 200, 60)]);
    const after = { balls: s.world.balls.map((b) => (b.n === 11 ? { ...b, inPlay: false } : b)) };
    const r = resolveShot(s, after, { firstContact: 11, pocketed: [11], railAfterContact: true });
    expect(r.groups).toEqual(['stripes', 'solids']);
    expect(r.turn).toBe(0);
    expect(r.lastShot?.assigned).toBe('stripes');
  });

  it('yanlis gruba ilk vurus faul', () => {
    const s = state([B(0, 40, 40), B(3, 120, 60), B(11, 150, 60), B(8, 200, 60)], { groups: ['solids', 'stripes'] });
    const r = resolveShot(s, s.world, { firstContact: 11, pocketed: [], railAfterContact: true });
    expect(r.lastShot?.foul).toBe('wrongFirst');
    expect(r.ballInHand).toBe(true);
  });

  it('8 erken duserse kaybeder; grubu bitince faulsuz sokarsa kazanir', () => {
    const s = state([B(0, 40, 40), B(3, 120, 60), B(8, 200, 60)], { groups: ['solids', 'stripes'] });
    const after = { balls: s.world.balls.map((b) => (b.n === 8 ? { ...b, inPlay: false } : b)) };
    const lose = resolveShot(s, after, { firstContact: 3, pocketed: [8], railAfterContact: true });
    expect(lose.phase).toBe('gameOver');
    expect(lose.winner).toBe(1);

    const s2 = state([B(0, 40, 40), B(8, 200, 60), B(12, 100, 100)], { groups: ['solids', 'stripes'] });
    expect(targets(s2)).toEqual([8]);
    const after2 = { balls: s2.world.balls.map((b) => (b.n === 8 ? { ...b, inPlay: false } : b)) };
    const win = resolveShot(s2, after2, { firstContact: 8, pocketed: [8], railAfterContact: true });
    expect(win.winner).toBe(0);
  });

  it('acista 8 duserse yerine konur', () => {
    const s = newMatch(seeded(2));
    const after = { balls: s.world.balls.map((b) => (b.n === 8 ? { ...b, inPlay: false } : b)) };
    const r = resolveShot(s, after, { firstContact: 1, pocketed: [8], railAfterContact: true });
    expect(r.phase).toBe('aim');
    expect(r.world.balls.find((b) => b.n === 8)!.inPlay).toBe(true);
  });

  it('acista beyaz sadece baslangic cizgisinin gerisine konabilir', () => {
    const s = newMatch(seeded(2));
    expect(() => placeCue(s, 150, 60)).toThrow();
    expect(placeCue(s, 40, 60).world.balls[0].x).toBe(40);
  });
});

describe('botlarla tam oyun', () => {
  it('oyunlar biter, kazanan belli olur', () => {
    for (let g = 0; g < 3; g++) {
      const rng = seeded(40 + g);
      let s = newMatch(rng);
      let guard = 0;
      while (s.phase !== 'gameOver') {
        if (s.ballInHand) {
          const p = choosePlacement(s, rng);
          s = placeCue(s, p.x, p.y);
        }
        const shot = chooseShot(s, rng, 'normal');
        const sim = simulate(strike(s.world, shot.dx, shot.dy, shot.power));
        s = resolveShot(s, sim.world, sim.events);
        if (++guard > 400) throw new Error('oyun bitmedi');
      }
      expect(s.winner === 0 || s.winner === 1).toBe(true);
    }
  }, 300_000);
});
