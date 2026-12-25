import { describe, expect, it } from 'vitest';
import { ADAPTERS } from './index';
import { buildSteps, diff, framesFor, makeFrame, patch, type StoredFrame } from './replay';

/** Tekrarlanabilir rastgelelik */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const json = (v: unknown) => JSON.parse(JSON.stringify(v ?? null));

describe('fark kaydi', () => {
  it('nesne, dizi, silinen alan ve tur degisimi', () => {
    const cases: [unknown, unknown][] = [
      [{ a: 1, b: { c: [1, 2, 3] } }, { a: 1, b: { c: [1, 9, 3, 4] } }],
      [{ a: 1, b: 2 }, { a: 1 }],
      [{ a: 1 }, { a: 1, b: undefined, c: null }],
      [[1, 2, 3], []],
      [null, { x: 1 }],
      [{ x: [1] }, { x: { 0: 1 } }],
      [[{ id: 'a' }, { id: 'b' }], [{ id: 'b' }]],
    ];
    for (const [a, b] of cases) expect(json(patch(json(a), json(diff(a, b))))).toEqual(json(b));
  });
  it('ayni degerde kayit olusmaz', () => expect(diff({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBeUndefined());
});

const CONFIGS: Record<string, unknown> = { pisti: { players: 4, hands: 1 }, tavla: { matchLength: 1 }, okey: { mode: 'canak', hands: 1 }, okey101: { hands: 1 }, batak: { hands: 1 }, poker: { players: 4 }, bilardo: {}, satranc: {}, rulet: { players: 3, rounds: 5 } };

describe('mac tekrari: her oyunda her adim canli oyunla ayni', () => {
  for (const [id, cfg] of Object.entries(CONFIGS)) {
    it(id, () => {
      const a = ADAPTERS[id as keyof typeof ADAPTERS]!;
      const rng = seeded(7);
      const config = a.normalizeConfig(cfg);
      const seats = Array.from({ length: a.seatsFor(config) }, (_, i) => i);
      const me = 1;
      let state = a.init(config, rng);
      const frames: StoredFrame[] = [makeFrame(a, null, state, seats)];
      const want = [{ pub: a.publicView(state, null), hand: a.privateView(state, me) }];
      for (let i = 0; i < 160 && !a.isOver(state); i++) {
        const turn = a.turnOf(state);
        const next = turn === null ? a.autoAdvance(state, rng) : a.act(state, turn, a.botAction(state, turn, rng, 'easy'), rng);
        if (!next) break;
        frames.push(makeFrame(a, state, next, seats));
        want.push({ pub: a.publicView(next, state), hand: a.privateView(next, me) });
        state = next;
      }
      expect(frames.length).toBeGreaterThan(10);
      const mine = framesFor(json(frames), me);
      expect(json(buildSteps(mine))).toEqual(json(want));
      // Rakiplerin eli gonderilmez
      for (const f of mine) expect(Object.keys(f).every((k) => k === 'p' || k === 'h')).toBe(true);
    }, 30_000);
  }
});
