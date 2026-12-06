import { describe, expect, it } from 'vitest';
import type { Rng } from '../cards';
import { okeyOf, type Color, type Tile } from '../okey/tiles';
import {
  attach,
  canSwapOkey,
  checkOpen,
  DEFAULT_101,
  discard,
  discardPenalty,
  drawPile,
  layMelds,
  newGame,
  nextHand,
  open,
  Okey101Error,
  returnDiscard,
  swapOkey,
  takeDiscard,
  type Okey101State,
} from './engine';
import { planDraw, planPlay, type BotAction } from './bot';
import { bestPointMelds } from './solver';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

let uid = 0;
const T = (color: Color, num: number): Tile => ({ id: `t${uid++}`, color, num });
const OKEY = okeyOf({ color: 0, num: 4 }); // okey = kirmizi 5
const J = () => T(0, 5);
const ids = (ts: Tile[]) => ts.map((t) => t.id);

function setup(hand0: Tile[], partial: Partial<Okey101State> = {}): Okey101State {
  const base = newGame(DEFAULT_101, seeded(3));
  return { ...base, okey: OKEY, turn: 0, phase: 'play', mustUse: null, hands: [hand0, base.hands[1], base.hands[2], base.hands[3]], ...partial };
}

describe('dagitim', () => {
  it('21 tas, baslayana 22', () => {
    const s = newGame(DEFAULT_101, seeded(4));
    expect(s.hands[s.turn]).toHaveLength(22);
    expect(s.hands.filter((h) => h.length === 21)).toHaveLength(3);
    expect(s.pile).toHaveLength(106 - 1 - 85);
  });
});

describe('cozucu', () => {
  it('en yuksek puanli dizilim', () => {
    const tiles = [T(1, 10), T(1, 11), T(1, 12), T(1, 13), T(2, 13), T(3, 13), T(0, 13), T(2, 1), T(2, 2), T(2, 3)];
    // 10-11-12-13 (46) + 13'lu grup 3 kirmizi/mavi/sari 39 + 1-2-3 (6) = 91 ya da 10-11-12 + 13x4 = 33+52 = 85 (+6)
    expect(bestPointMelds(tiles, OKEY).points).toBe(91);
  });
});

describe('acma', () => {
  const big = [T(1, 11), T(1, 12), T(1, 13), T(2, 10), T(2, 11), T(2, 12), T(2, 13), T(0, 9), T(1, 9), T(3, 9), T(3, 2)];
  // 36 + 46 + 27 = 109

  it('101 ve ustu ile acilir; altinda acilmaz', () => {
    const s = setup(big);
    const groups = [ids(big.slice(0, 3)), ids(big.slice(3, 7)), ids(big.slice(7, 10))];
    expect(checkOpen(s, 0, groups, 'melds')).toMatchObject({ ok: true, points: 109 });
    expect(checkOpen(s, 0, groups.slice(0, 2), 'melds')).toMatchObject({ ok: false, error: 'notEnough' });
    const r = open(s, 0, groups, 'melds');
    expect(r.opened[0]).toBe('melds');
    expect(r.table).toHaveLength(3);
    expect(r.hands[0]).toHaveLength(1);
  });

  it('5 cift ile acilir; ciftle acan yeni seri acamaz', () => {
    const p = [T(1, 1), T(1, 1), T(2, 3), T(2, 3), T(3, 8), T(3, 8), T(0, 11), T(0, 11), T(1, 12), T(1, 12)];
    const extra = [T(2, 6), T(2, 7), T(2, 8), T(3, 2)];
    const s = setup([...p, ...extra]);
    const groups = [0, 2, 4, 6, 8].map((i) => ids(p.slice(i, i + 2)));
    const r = open(s, 0, groups, 'pairs');
    expect(r.opened[0]).toBe('pairs');
    expect(() => (open as any)(r, 0, [ids(extra.slice(0, 3))], 'melds')).toThrow(Okey101Error);
  });

  it('elde atacak tas kalmayacak sekilde acilamaz', () => {
    const s = setup(big.slice(0, 10));
    const groups = [ids(big.slice(0, 3)), ids(big.slice(3, 7)), ids(big.slice(7, 10))];
    expect(checkOpen(s, 0, groups, 'melds').ok).toBe(false);
  });
});

describe('yandan alma', () => {
  it('alinan tas kullanilmadan atilamaz; hicbir sey koymadan geri konabilir', () => {
    const base = newGame(DEFAULT_101, seeded(8));
    let s = discard(base, base.turn, base.hands[base.turn][0].id);
    const seat = s.turn;
    s = takeDiscard(s, seat);
    expect(s.mustUse).not.toBeNull();
    expect(() => discard(s, seat, s.hands[seat][0].id)).toThrow(Okey101Error);
    s = returnDiscard(s, seat);
    expect(s.phase).toBe('draw');
    s = drawPile(s, seat);
    expect(s.phase).toBe('play');
  });
});

describe('cezalar', () => {
  it('islenebilir tas ve okey atmak +101', () => {
    const run = [T(3, 6), T(3, 7), T(3, 8)];
    const hand = [T(3, 9), J(), T(1, 2), T(1, 4)];
    const s = setup(hand, { table: [{ id: 1, owner: 1, kind: 'run', tiles: run, jokerOwner: 1 }], opened: [null, 'melds', null, null] });
    expect(discard(s, 0, hand[0].id).penalties[0]).toBe(101);
    expect(discard(s, 0, hand[1].id).penalties[0]).toBe(101);
    expect(discard(s, 0, hand[2].id).penalties[0]).toBe(0);
  });

  it('yerdeki okeyi gercek tasla alma: okeyi koyana +101', () => {
    const joker = J();
    const run = [T(3, 6), joker, T(3, 8)];
    const real = T(3, 7);
    const s = setup([real, T(1, 2)], { table: [{ id: 1, owner: 2, kind: 'run', tiles: run, jokerOwner: 2 }], opened: ['melds', null, 'melds', null] });
    expect(canSwapOkey(s, 0, real.id, 1)).toBe(true);
    const r = swapOkey(s, 0, real.id, 1);
    expect(r.penalties[2]).toBe(101);
    expect(r.hands[0].some((t) => t.id === joker.id)).toBe(true);
  });

  it('isleme: serinin sonuna', () => {
    const run = [T(3, 6), T(3, 7), T(3, 8)];
    const t9 = T(3, 9);
    const s = setup([t9, T(1, 2)], { table: [{ id: 1, owner: 1, kind: 'run', tiles: run, jokerOwner: 1 }], opened: ['melds', 'melds', null, null] });
    const r = attach(s, 0, t9.id, 1);
    expect(r.table[0].tiles.map((t) => t.num)).toEqual([6, 7, 8, 9]);
  });
});

describe('el sonu puanlama', () => {
  it('normal bitis: bitiren -101, acmayan +202, acan elde kalan toplami', () => {
    const last = T(1, 2);
    const s = setup([last], {
      opened: ['melds', 'melds', null, 'pairs'],
      hands: [[last], [T(1, 10), T(2, 3)], [T(0, 1)], [T(3, 4)]],
    });
    const r = discard(s, 0, last.id);
    expect(r.result?.winner).toBe(0);
    // koltuk 3 ciftle acmis: 4 x2 = 8
    expect(r.result?.deltas).toEqual([-101, 13, 202, 8]);
  });

  it('okey atarak bitis katlar: -202 / +404; elde kalan okey 101', () => {
    const lastJ = J();
    const s = setup([lastJ], {
      opened: ['melds', 'melds', null, null],
      hands: [[lastJ], [J(), T(2, 3)], [T(0, 1)], [T(3, 4)]],
    });
    const r = discard(s, 0, lastJ.id);
    expect(r.result?.deltas).toEqual([-202, 104, 404, 404]);
  });

  it('acmis oyuncu istakadaki perleri tek hamlede masaya acar', () => {
    const run = [T(1, 7), T(1, 8), T(1, 9)];
    const grp = [T(0, 11), T(2, 11), T(3, 11)];
    const keep = T(2, 2);
    const s = setup([...run, ...grp, keep], { opened: ['melds', null, null, null] });
    const r = layMelds(s, 0, [ids(run), ids(grp)]);
    expect(r.hands[0].map((x) => x.id)).toEqual([keep.id]);
    expect(r.table.length).toBe(s.table.length + 2);
    // elde atacak tas kalmazsa reddedilir
    const s2 = setup([...run, ...grp], { opened: ['melds', null, null, null] });
    expect(() => layMelds(s2, 0, [ids(run), ids(grp)])).toThrow(Okey101Error);
    // acmamis oyuncu koyamaz
    expect(() => layMelds({ ...s, opened: [null, null, null, null] }, 0, [ids(run)])).toThrow(Okey101Error);
  });

  it('isler tasi atan (acmamis olsa da) 101 ceza yer, bitis tasi haric', () => {
    const fits = T(1, 10);
    const other = T(3, 2);
    const table = [{ id: 1, owner: 1, kind: 'run' as const, tiles: [T(1, 7), T(1, 8), T(1, 9)], jokerOwner: 1 }];
    const s = setup([fits, other], { table, opened: [null, 'melds', null, null] });
    expect(discardPenalty(s, 0, fits.id)).toBe(101);
    expect(discardPenalty(s, 0, other.id)).toBe(0);
    const fin = setup([fits], { table, opened: ['melds', 'melds', null, null] });
    expect(discardPenalty(fin, 0, fits.id)).toBe(0);
  });

  it('el sayisi dolunca oyun biter, en dusuk puan kazanir', () => {
    const last = T(1, 2);
    const s = setup([last], { config: { hands: 1, teams: false }, handNo: 1, opened: ['melds', null, null, null], hands: [[last], [T(1, 1)], [T(1, 1)], [T(1, 1)]] });
    const r = discard(s, 0, last.id);
    expect(r.phase).toBe('gameOver');
    expect(r.winner).toBe(0);
  });
});

function applyBot(s: Okey101State, seat: number, a: BotAction): Okey101State {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const e = engineFns;
  switch (a.type) {
    case 'draw':
      return e.drawPile(s, seat);
    case 'take':
      return e.takeDiscard(s, seat);
    case 'return':
      return e.returnDiscard(s, seat);
    case 'open':
      return e.open(s, seat, a.groups, a.kind);
    case 'lay':
      return e.layMeld(s, seat, a.ids);
    case 'layMany':
      return e.layMelds(s, seat, a.groups);
    case 'attach':
      return e.attach(s, seat, a.tileId, a.meldId);
    case 'swap':
      return e.swapOkey(s, seat, a.tileId, a.meldId);
    case 'discard':
      return e.discard(s, seat, a.tileId);
  }
}
import * as engineFns from './engine';

describe('botlarla tam oyun simulasyonu', () => {
  for (const teams of [false, true]) {
    it(`${teams ? 'esli' : 'tekli'}: eller hatasiz biter, 106 tas korunur`, () => {
      for (let g = 0; g < 2; g++) {
        const rng = seeded(700 + g);
        let s = newGame({ hands: 3, teams }, rng);
        let guard = 0;
        let opens = 0;
        while (s.phase !== 'gameOver') {
          if (s.phase === 'handOver') {
            s = nextHand(s, rng);
            continue;
          }
          const seat = s.turn;
          if (s.phase === 'draw') {
            s = applyBot(s, seat, planDraw(s, seat));
            continue;
          }
          const before = s.opened.filter(Boolean).length;
          for (const a of planPlay(s, seat, rng)) {
            s = applyBot(s, seat, a);
            if (a.type === 'return') break;
          }
          opens += Math.max(0, s.opened.filter(Boolean).length - before);
          const count = s.hands.flat().length + s.pile.length + s.discards.flat().length + s.table.reduce((n, m) => n + m.tiles.length, 0) + 1;
          if (s.phase !== 'handOver' && s.phase !== 'gameOver') expect(count).toBe(106);
          if (++guard > 20000) throw new Error('oyun bitmedi');
        }
        expect(s.history).toHaveLength(3);
        expect(s.winner).not.toBeNull();
        expect(opens).toBeGreaterThan(0);
      }
    }, 300_000);
  }
});
