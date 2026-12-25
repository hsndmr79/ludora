import { describe, expect, it } from 'vitest';
import { ADAPTERS } from './index';
import type { GameId } from './adapter';
import { findHighlights, mergeHighlights, type RoomHighlights } from './highlight';

const seeded = (seed: number) => {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0), s / 0x1_0000_0000);
};

/** Botlarla oynatir; durumlar sunucudaki gibi JSON'dan gecer. */
function run(game: GameId, config: unknown, seed: number, max = 4000) {
  const A = ADAPTERS[game]!;
  const rng = seeded(seed);
  let s = A.init(A.normalizeConfig(config), rng);
  let h: RoomHighlights | null = null;
  for (let i = 0; i < max && !A.isOver(s); i++) {
    s = JSON.parse(JSON.stringify(s));
    const turn = A.turnOf(s);
    const next = turn === null ? A.autoAdvance(s, rng) : A.act(s, turn, A.botAction(s, turn, rng, 'easy'), rng);
    h = mergeHighlights(h, game, s, next, A.isOver(next)) ?? h;
    s = next;
  }
  return { s, h: h!, over: A.isOver(s), winners: A.winners(s) };
}

describe('Oyun sonu ozeti', () => {
  const cases: [GameId, unknown][] = [
    ['pisti', { players: 2, hands: 3 }],
    ['pisti', { players: 4, teams: true, hands: 3 }],
    ['tavla', { matchLength: 3 }],
    ['okey', { hands: 3 }],
    ['okey101', { hands: 3 }],
    ['batak', { hands: 3 }],
    ['poker', { players: 4 }],
    ['bilardo', {}],
    ['rulet', { players: 3, rounds: 5 }],
  ];
  for (const [game, cfg] of cases)
    it(`${game}: oyun sonunda her koltugun puani ve en az bir guzel hamle var`, () => {
      const r = run(game, cfg, 7);
      expect(r.over).toBe(true);
      expect(Object.keys(r.h.points!)).toHaveLength(ADAPTERS[game]!.seatsFor(ADAPTERS[game]!.normalizeConfig(cfg)));
      expect(Object.values(r.h.points!).every(Number.isFinite)).toBe(true);
      expect(Object.keys(r.h.best).length).toBeGreaterThan(0);
    });

  it('satranc: mat eden oyuncu ve alinan tas dogru koltuga yazilir', () => {
    const A = ADAPTERS.satranc!;
    let s: any = { ...(A.init({}, seeded(1)) as any), white: 1 };
    let h: RoomHighlights | null = null;
    // Coban mati: beyaz (koltuk 1) 4. hamlede mat eder
    for (const [i, uci] of ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'].entries()) {
      const n = A.act(s, i % 2 === 0 ? 1 : 0, { type: 'move', uci }, seeded(1));
      h = mergeHighlights(h, 'satranc', s, n, A.isOver(n)) ?? h;
      s = n;
    }
    expect(A.isOver(s)).toBe(true);
    expect(h!.best).toEqual({ '1': { key: 'mate', n: 4, score: 100 } });
    expect(h!.points).toBeUndefined();
  });

  it('daha zayif hamle iyisinin yerine gecmez; degisiklik yoksa null', () => {
    const cur: RoomHighlights = { best: { '0': { key: 'pisti', n: 20, score: 120 } } };
    const prev = { phase: 'playing', lastEvent: null };
    const next = { phase: 'playing', lastEvent: { type: 'capture', seat: 0, pisti: 10, taken: [1, 2] } };
    expect(findHighlights('pisti', prev, next)[0]).toMatchObject({ seat: 0, key: 'pisti', n: 10 });
    expect(mergeHighlights(cur, 'pisti', prev, next, false)).toBeNull();
  });
});
