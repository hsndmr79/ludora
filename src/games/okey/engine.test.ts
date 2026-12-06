import { describe, expect, it } from 'vitest';
import type { Rng } from '../cards';
import { bestMelds, createTiles, handComplete, okeyOf, pairsInfo, type Color, type Tile } from './tiles';
import { DEFAULT_OKEY, discard, draw, finish, finishKindIf, newGame, nextHand, OkeyError, showIndicator, canShowIndicator, type OkeyState } from './engine';
import { botShouldShow, chooseDiscard, chooseDraw } from './bot';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

let uid = 0;
const T = (color: Color, num: number): Tile => ({ id: `t${uid++}`, color, num });
const FAKE = (): Tile => ({ id: `f${uid++}`, color: 0, num: 0, fake: true });
// Okey: kirmizi 5 (gosterge kirmizi 4)
const OKEY = okeyOf({ color: 0, num: 4 });

describe('taslar', () => {
  it('106 tas, okey gostergenin bir ustu, 13un ustu 1', () => {
    expect(createTiles()).toHaveLength(106);
    expect(okeyOf({ color: 2, num: 7 })).toEqual({ color: 2, num: 8 });
    expect(okeyOf({ color: 1, num: 13 })).toEqual({ color: 1, num: 1 });
  });
});

describe('per cozucu', () => {
  it('seri ve grup', () => {
    const tiles = [T(1, 3), T(1, 4), T(1, 5), T(2, 9), T(3, 9), T(1, 9)];
    expect(bestMelds(tiles, OKEY).covered).toBe(6);
  });

  it('okey joker olarak bosluk doldurur, sahte okey okeyin degerini alir', () => {
    // okey = kirmizi 5. Sahte okey = kirmizi 5 gibi davranir.
    const tiles = [T(0, 4), FAKE(), T(0, 6), T(0, 5) /* gercek okey = joker */, T(2, 2), T(2, 4)];
    expect(bestMelds(tiles, OKEY).covered).toBe(6);
  });

  it('12-13-1 seri olur ama 13-1-2 olmaz', () => {
    expect(bestMelds([T(2, 12), T(2, 13), T(2, 1)], OKEY).covered).toBe(3);
    expect(bestMelds([T(2, 13), T(2, 1), T(2, 2)], OKEY).covered).toBe(0);
  });

  it('okey serinin basinda da kullanilabilir (okey-okey-13)', () => {
    expect(bestMelds([T(0, 5), T(0, 5), T(3, 13)], OKEY).covered).toBe(3);
  });

  it('grupta ayni renk iki kez olmaz', () => {
    expect(bestMelds([T(1, 7), T(1, 7), T(2, 7)], OKEY).covered).toBe(0);
  });

  it('14 taslik bitmis el', () => {
    const hand = [T(1, 1), T(1, 2), T(1, 3), T(2, 10), T(2, 11), T(2, 12), T(2, 13), T(3, 6), T(1, 6), T(2, 6), T(0, 9), T(1, 9), T(3, 9), T(0, 5)];
    expect(handComplete(hand, OKEY)).toBe('melds');
  });

  it('7 cift ile bitis (okey cift yerine gecer)', () => {
    const hand = [T(1, 1), T(1, 1), T(2, 3), T(2, 3), T(3, 8), T(3, 8), T(0, 11), T(0, 11), T(1, 12), T(1, 12), T(2, 2), T(2, 2), T(3, 13), T(0, 5)];
    expect(pairsInfo(hand, OKEY).complete).toBe(true);
    expect(handComplete(hand, OKEY)).toBe('pairs');
  });
});

describe('oyun akisi', () => {
  it('dagitim: ilk oyuncu 15, digerleri 14, gosterge disarida, deste 48', () => {
    const s = newGame(DEFAULT_OKEY, seeded(5));
    expect(s.hands[s.turn]).toHaveLength(15);
    expect(s.hands.filter((h) => h.length === 14)).toHaveLength(3);
    expect(s.pile).toHaveLength(106 - 1 - 57);
    expect(s.indicator.fake).toBeFalsy();
    expect(s.phase).toBe('discard');
  });

  it('sira disi oyuncu oynayamaz; once cekmeden atilamaz', () => {
    const s = newGame(DEFAULT_OKEY, seeded(5));
    const other = (s.turn + 1) % 4;
    expect(() => discard(s, other, s.hands[other][0].id)).toThrow(OkeyError);
    const s2 = discard(s, s.turn, s.hands[s.turn][0].id);
    expect(() => discard(s2, s2.turn, s2.hands[s2.turn][0].id)).toThrow(OkeyError);
    const s3 = draw(s2, s2.turn, 'discard');
    expect(s3.hands[s3.turn]).toHaveLength(15);
  });

  it('bitmemis elle bitirilemez', () => {
    const s = newGame(DEFAULT_OKEY, seeded(5));
    const t = s.hands[s.turn].find((x) => !finishKindIf(s, s.turn, x.id));
    expect(() => finish(s, s.turn, t!.id)).toThrow(OkeyError);
  });

  it('okey atarak bitis -4, cifte -4, cifte+okey -8, normal -2', () => {
    const base = newGame(DEFAULT_OKEY, seeded(5));
    const melds = [T(1, 1), T(1, 2), T(1, 3), T(2, 10), T(2, 11), T(2, 12), T(2, 13), T(3, 6), T(1, 6), T(2, 6), T(0, 9), T(1, 9), T(3, 9), T(3, 1)];
    const okeyTile = T(0, 5);
    const s: OkeyState = { ...base, okey: OKEY, turn: 0, phase: 'discard', hands: [[...melds, okeyTile], base.hands[1], base.hands[2], base.hands[3]] };
    // okey atinca kalan 14 bitmis mi? Kalan: melds (14) ama T(3,1) acik -> bitmez; once 3-1 yerine bitmis el kuralim
    const fin = [T(1, 1), T(1, 2), T(1, 3), T(2, 10), T(2, 11), T(2, 12), T(2, 13), T(3, 6), T(1, 6), T(2, 6), T(0, 9), T(1, 9), T(3, 9), T(0, 9)];
    const s2: OkeyState = { ...s, hands: [[...fin, okeyTile], ...s.hands.slice(1)] };
    // fin: 0-9 iki kez var -> grup 9 (0,1,3) + fazladan 0-9: tamam degil; okeyi elde tutup 0-9 atilirsa okey 9 grubunu 4 yapar
    const k1 = finishKindIf(s2, 0, fin[13].id);
    expect(k1).toBe('normal');
    const r1 = finish(s2, 0, fin[13].id);
    expect(r1.result?.pointDeltas).toEqual([0, -2, -2, -2]);

    const fin2 = [T(1, 1), T(1, 2), T(1, 3), T(2, 10), T(2, 11), T(2, 12), T(2, 13), T(3, 6), T(1, 6), T(2, 6), T(0, 9), T(1, 9), T(3, 9), T(2, 9)];
    const s3: OkeyState = { ...s, hands: [[...fin2, okeyTile], ...s.hands.slice(1)] };
    expect(finishKindIf(s3, 0, okeyTile.id)).toBe('okey');
    expect(finish(s3, 0, okeyTile.id).result?.pointDeltas).toEqual([0, -4, -4, -4]);

    const pairs = [T(1, 1), T(1, 1), T(2, 3), T(2, 3), T(3, 8), T(3, 8), T(0, 11), T(0, 11), T(1, 12), T(1, 12), T(2, 2), T(2, 2), T(3, 13), T(3, 13)];
    const s4: OkeyState = { ...s, hands: [[...pairs, okeyTile], ...s.hands.slice(1)] };
    expect(finishKindIf(s4, 0, okeyTile.id)).toBe('pairsOkey');
    expect(finish(s4, 0, okeyTile.id).result?.pointDeltas).toEqual([0, -8, -8, -8]);
  });

  it('gosterge: ilk turda gosterilir, digerleri -1; canakta yarim canak', () => {
    const base = newGame(DEFAULT_OKEY, seeded(5));
    const ind = base.indicator;
    const hands = base.hands.map((h) => h.slice());
    hands[2] = [...hands[2].slice(1), { id: 'gx', color: ind.color, num: ind.num }];
    const s: OkeyState = { ...base, hands };
    expect(canShowIndicator(s, 2)).toBe(true);
    const r = showIndicator(s, 2);
    expect(r.points).toEqual([19, 19, 20, 19]);
    expect(canShowIndicator(r, 2)).toBe(false);

    const c = newGame({ ...DEFAULT_OKEY, mode: 'canak' }, seeded(5));
    expect(c.pot).toBe(DEFAULT_OKEY.potShare * 4);
    const ch = c.hands.map((h) => h.slice());
    ch[1] = [...ch[1].slice(1), { id: 'gy', color: c.indicator.color, num: c.indicator.num }];
    const r2 = showIndicator({ ...c, hands: ch }, 1);
    expect(r2.chips[1]).toBe(DEFAULT_OKEY.startChips - DEFAULT_OKEY.potShare + DEFAULT_OKEY.potShare * 2);
    expect(r2.pot).toBe(DEFAULT_OKEY.potShare * 2);
  });
});

describe('botlarla tam oyun simulasyonu', () => {
  for (const mode of ['classic', 'canak'] as const) {
    it(`${mode}: eller hatasiz biter, tas sayilari korunur`, () => {
      for (let g = 0; g < 4; g++) {
        const rng = seeded(900 + g);
        let s = newGame({ ...DEFAULT_OKEY, mode, startPoints: 6 }, rng);
        let guard = 0;
        let finishes = 0;
        while (s.phase !== 'gameOver') {
          if (s.phase === 'handOver') {
            if (s.result?.winner !== null) finishes++;
            s = nextHand(s, rng);
            continue;
          }
          const seat = s.turn;
          if (botShouldShow(s, seat)) s = showIndicator(s, seat);
          if (s.phase === 'draw') {
            s = draw(s, seat, s.discards[(seat + 3) % 4].length ? chooseDraw(s, seat, rng) : 'pile');
            continue;
          }
          const d = chooseDiscard(s, seat, rng);
          s = d.finish ? finish(s, seat, d.tileId) : discard(s, seat, d.tileId);
          const total = s.hands.flat().length + s.pile.length + s.discards.flat().length + 1 + (s.lastEvent?.type === 'finish' ? 1 : 0);
          expect(total).toBe(106);
          if (++guard > 20000) throw new Error('oyun bitmedi');
        }
        expect(s.winner).not.toBeNull();
        expect(finishes).toBeGreaterThan(0);
      }
    }, 240_000);
  }
});

describe('canak okey kurallari', () => {
  const C = { ...DEFAULT_OKEY, mode: 'canak' as const };
  const share = C.potShare;
  // Bitmis el (seri + grup), okey = kirmizi 5, gosterge kirmizi 4
  const melds = () => [T(1, 1), T(1, 2), T(1, 3), T(2, 7), T(3, 7), T(1, 7), T(2, 10), T(2, 11), T(2, 12), T(2, 13), T(3, 4), T(3, 5), T(3, 6), T(3, 7)];
  const redMelds = () => [T(0, 1), T(0, 2), T(0, 3), T(0, 7), T(0, 8), T(0, 9), T(0, 10), T(0, 11), T(0, 12), T(0, 13), T(0, 2), T(0, 3), T(0, 4), T(0, 6)];
  const setup = (hand: Tile[], last: Tile, mult = 1, pot = share * 4): OkeyState => {
    const base = newGame(C, seeded(11));
    const s: OkeyState = { ...base, indicator: { id: 'ind', color: 0, num: 4 }, okey: OKEY, turn: 0, phase: 'discard', pot, potMult: mult };
    return { ...s, hands: [[...hand, last], ...base.hands.slice(1)] };
  };

  it('normal bitis: canak devreder, carpan artar', () => {
    const s = setup(melds(), T(2, 1), 1);
    const r = finish(s, 0, s.hands[0][14].id);
    expect(r.result?.kind).toBe('normal');
    expect(r.pot).toBe(share * 4);
    expect(r.potMult).toBe(2);
    expect(r.chips).toEqual(s.chips);
  });

  it('okey atarak bitis: canak + carpan bonusu, carpan sifirlanir', () => {
    const okeyTile = T(0, 5);
    const s = setup(melds(), okeyTile, 3, 1000);
    const r = finish(s, 0, okeyTile.id);
    const per = share * 2;
    expect(r.result?.potWon).toBe(1000);
    expect(r.chips[0] - s.chips[0]).toBe(1000 + per * 3);
    expect(r.chips[1] - s.chips[1]).toBe(-per);
    expect(r.pot).toBe(0);
    expect(r.potMult).toBe(1);
  });

  it('renk okey kazanci iki katina cikarir', () => {
    const okeyTile = T(0, 5);
    const s = setup(redMelds(), okeyTile, 1, 900);
    const r = finish(s, 0, okeyTile.id);
    expect(r.result?.renk).toBe(true);
    expect(r.chips[0] - s.chips[0]).toBe(1800);
    expect(r.result?.pointDeltas).toEqual([0, -8, -8, -8]);
  });

  it('okeyi yere atan canaga bir pay ceza koyar', () => {
    const okeyTile = T(0, 5);
    const s = setup(melds().slice(0, 13).concat(T(1, 13)), okeyTile);
    const r = discard(s, 0, okeyTile.id);
    expect(r.pot).toBe(s.pot + share);
    expect(r.chips[0]).toBe(s.chips[0] - share);
    expect(r.lastEvent?.penalty).toBe(share);
  });
});
