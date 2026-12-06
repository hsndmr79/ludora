import { describe, expect, it } from 'vitest';
import type { Card, Rank, Rng, Suit } from '../cards';
import { chooseTrump, DEFAULT_BATAK, legalCards, newGame, nextHand, placeBid, playCard, trickWinner, type BatakState } from './engine';
import { chooseBid, chooseCard, chooseTrumpSuit, estimateTricks } from './bot';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}
const C = (rank: Rank, suit: Suit): Card => ({ id: rank + suit, rank, suit });

describe('batak kurallari', () => {
  it('dagitim: herkese 13 kart, ihale dagitanin sagindan baslar', () => {
    const s = newGame(DEFAULT_BATAK, seeded(1));
    expect(s.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
    expect(new Set(s.hands.flat().map((c) => c.id)).size).toBe(52);
    expect(s.turn).toBe(0);
    expect(s.phase).toBe('bid');
  });

  it('ihale: en yuksek teklif alir; herkes pas gecerse dagitan en az 5 alir', () => {
    let s = newGame(DEFAULT_BATAK, seeded(2));
    s = placeBid(s, 0, 6);
    expect(() => placeBid(s, 1, 6)).toThrow();
    s = placeBid(s, 1, 0);
    s = placeBid(s, 2, 8);
    s = placeBid(s, 3, 0);
    expect(s.phase).toBe('trump');
    expect(s.bidder).toBe(2);
    expect(s.bid).toBe(8);

    let p = newGame(DEFAULT_BATAK, seeded(3));
    p = placeBid(placeBid(placeBid(p, 0, 0), 1, 0), 2, 0);
    expect(() => placeBid(p, 3, 0)).toThrow();
    p = placeBid(p, 3, 5);
    expect(p.bidder).toBe(3);
  });

  it('renge uyma, yukseltme ve koz cakma zorunlu; koz kirilmadan koz acilmaz', () => {
    const base = newGame(DEFAULT_BATAK, seeded(4));
    const s: BatakState = {
      ...base,
      phase: 'play',
      trump: 'S',
      bidder: 0,
      bid: 5,
      turn: 1,
      trick: [{ seat: 0, card: C('10', 'H') }],
      hands: [[], [C('2', 'H'), C('Q', 'H'), C('3', 'S')], [C('4', 'S'), C('9', 'S'), C('5', 'D')], [C('A', 'D'), C('7', 'C')]],
    };
    expect(legalCards(s, 1).map((c) => c.id)).toEqual(['QH']);
    const s2: BatakState = { ...s, turn: 2, trick: [{ seat: 0, card: C('10', 'H') }, { seat: 1, card: C('5', 'S') }] };
    expect(legalCards(s2, 2).map((c) => c.id)).toEqual(['9S']);
    const s3: BatakState = { ...s, turn: 3, trick: [{ seat: 0, card: C('10', 'H') }] };
    expect(legalCards(s3, 3)).toHaveLength(2);
    const lead: BatakState = { ...s, turn: 1, trick: [], trumpBroken: false };
    expect(legalCards(lead, 1).map((c) => c.id)).toEqual(['2H', 'QH']);
    expect(trickWinner([{ seat: 0, card: C('A', 'H') }, { seat: 1, card: C('2', 'S') }, { seat: 2, card: C('K', 'H') }], 'S')!.seat).toBe(1);
  });

  it('puan: tutturan aldigi kadar arti, batan ihale kadar eksi', () => {
    const s = newGame(DEFAULT_BATAK, seeded(5));
    const bidder = 0;
    let st: BatakState = { ...s, phase: 'play', trump: 'S', bidder, bid: 7, turn: 0, tricks: [6, 3, 2, 1], hands: [[C('A', 'S')], [C('2', 'H')], [C('3', 'H')], [C('4', 'H')]], trumpBroken: true };
    st = playCard(st, 0, 'AS');
    st = playCard(st, 1, '2H');
    st = playCard(st, 2, '3H');
    st = playCard(st, 3, '4H');
    expect(st.tricks).toEqual([7, 3, 2, 1]);
    expect(st.lastHand?.made).toBe(true);
    expect(st.scores).toEqual([7, 3, 2, 1]);

    let f: BatakState = { ...s, phase: 'play', trump: 'S', bidder, bid: 9, turn: 0, tricks: [6, 3, 2, 1], hands: [[C('2', 'H')], [C('A', 'H')], [C('3', 'H')], [C('4', 'H')]], trumpBroken: true };
    for (const [seat, id] of [[0, '2H'], [1, 'AH'], [2, '3H'], [3, '4H']] as const) f = playCard(f, seat, id);
    expect(f.lastHand?.made).toBe(false);
    expect(f.scores).toEqual([-9, 4, 2, 1]);
  });

  it('bot el tahmini: guclu koz eli yuksek cikar', () => {
    const strong = [C('A', 'S'), C('K', 'S'), C('Q', 'S'), C('J', 'S'), C('10', 'S'), C('9', 'S'), C('A', 'H'), C('K', 'H'), C('A', 'D'), C('2', 'D'), C('3', 'C'), C('4', 'C'), C('5', 'C')];
    expect(estimateTricks(strong, 'S')).toBeGreaterThan(8);
  });
});

describe('botlarla tam oyun', () => {
  it('eller hatasiz biter, her el 13 el alinir', () => {
    for (let g = 0; g < 6; g++) {
      const rng = seeded(100 + g);
      let s = newGame({ hands: 5 }, rng);
      let guard = 0;
      while (s.phase !== 'gameOver') {
        if (s.phase === 'handOver') {
          expect(s.tricks.reduce((a, b) => a + b, 0)).toBe(13);
          s = nextHand(s, rng);
          continue;
        }
        const seat = s.turn;
        if (s.phase === 'bid') s = placeBid(s, seat, chooseBid(s, seat, rng));
        else if (s.phase === 'trump') s = chooseTrump(s, seat, chooseTrumpSuit(s, seat));
        else s = playCard(s, seat, chooseCard(s, seat, rng).id);
        if (++guard > 5000) throw new Error('bitmedi');
      }
      expect(s.winner).not.toBeNull();
      expect(s.handNo).toBe(5);
    }
  });
});
