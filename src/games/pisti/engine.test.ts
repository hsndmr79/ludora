import { describe, expect, it } from 'vitest';
import type { Card, Rng } from '../cards';
import { createDeck } from '../cards';
import { newGame, nextHand, playCard, scoreHand, PistiError, type PistiConfig, type PistiState } from './engine';
import { chooseCard } from './bot';

/** Tekrarlanabilir testler icin basit tohumlu rastgele sayi ureteci. */
function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

const C = (id: string): Card => createDeck().find((c) => c.id === id)!;
const cfg2: PistiConfig = { players: 2, teams: false, target: 101 };

/** Elle kurulmus durum. */
function setup(partial: Partial<PistiState>): PistiState {
  const base = newGame(cfg2, seeded(1));
  return { ...base, ...partial };
}

describe('deste ve dagitim', () => {
  it('52 benzersiz kart', () => {
    const d = createDeck();
    expect(d).toHaveLength(52);
    expect(new Set(d.map((c) => c.id)).size).toBe(52);
  });

  it('2 kisilik dagitim: ortada 4, ellerde 4er, destede 40', () => {
    const s = newGame(cfg2, seeded(7));
    expect(s.pile).toHaveLength(4);
    expect(s.pileHidden).toBe(3);
    expect(s.hands.map((h) => h.length)).toEqual([4, 4]);
    expect(s.deck).toHaveLength(40);
    expect(s.turn).toBe(1); // dagiticinin solundaki baslar
  });

  it('4 kisilik dagitim', () => {
    const s = newGame({ players: 4, teams: true, target: 151 }, seeded(3));
    expect(s.hands.map((h) => h.length)).toEqual([4, 4, 4, 4]);
    expect(s.deck).toHaveLength(32);
    expect(s.totals).toHaveLength(2);
  });
});

describe('hamle kurallari', () => {
  it('sira olmayan oyuncu oynayamaz, elde olmayan kart oynanamaz', () => {
    const s = newGame(cfg2, seeded(7));
    const other = (s.turn + 1) % 2;
    expect(() => playCard(s, other, s.hands[other][0].id)).toThrow(PistiError);
    expect(() => playCard(s, s.turn, 'XX')).toThrow(PistiError);
  });

  it('ayni degerle alma', () => {
    const s = setup({ pile: [C('3S'), C('7H')], pileHidden: 0, hands: [[C('7C'), C('2D')], [C('9S')]], turn: 0, deck: [C('KD')] });
    const r = playCard(s, 0, '7C');
    expect(r.pile).toHaveLength(0);
    expect(r.captured[0].map((c) => c.id).sort()).toEqual(['3S', '7C', '7H'].sort());
    expect(r.lastEvent?.pisti).toBe(0);
    expect(r.lastCapturer).toBe(0);
  });

  it('Vale her seyi alir ama tek karta Vale pisti sayilmaz', () => {
    const s = setup({ pile: [C('5H')], pileHidden: 0, hands: [[C('JS'), C('2D')], [C('9S')]], turn: 0 });
    const r = playCard(s, 0, 'JS');
    expect(r.captured[0]).toHaveLength(2);
    expect(r.pistiPoints[0]).toBe(0);
  });

  it('Pisti = 10 puan', () => {
    const s = setup({ pile: [C('8D')], pileHidden: 0, hands: [[C('8S'), C('2D')], [C('9S')]], turn: 0 });
    const r = playCard(s, 0, '8S');
    expect(r.lastEvent?.pisti).toBe(10);
    expect(r.pistiPoints[0]).toBe(10);
  });

  it('Vale ile Vale pistisi = 20 puan', () => {
    const s = setup({ pile: [C('JD')], pileHidden: 0, hands: [[C('JC'), C('2D')], [C('9S')]], turn: 0 });
    const r = playCard(s, 0, 'JC');
    expect(r.lastEvent?.pisti).toBe(20);
  });

  it('bos yere Vale atilinca alinmaz, yere konur', () => {
    const s = setup({ pile: [], pileHidden: 0, hands: [[C('JC'), C('2D')], [C('9S')]], turn: 0 });
    const r = playCard(s, 0, 'JC');
    expect(r.pile.map((c) => c.id)).toEqual(['JC']);
  });

  it('eller bitince desteden yeniden 4er dagitilir', () => {
    const deck = ['AS', 'AH', 'AD', 'AC', 'KS', 'KH', 'KD', 'KC'].map(C);
    const s = setup({ pile: [C('3S')], pileHidden: 0, hands: [[C('4S')], [C('5S')]], turn: 0, deck });
    const r = playCard(playCard(s, 0, '4S'), 1, '5S');
    expect(r.hands.map((h) => h.length)).toEqual([4, 4]);
    expect(r.deck).toHaveLength(0);
    expect(r.phase).toBe('playing');
  });
});

describe('el sonu ve puanlama', () => {
  it('yerde kalanlar son alana gider ve puanlar hesaplanir', () => {
    const s = setup({
      pile: [C('9H')],
      pileHidden: 0,
      hands: [[C('4S')], [C('5S')]],
      captured: [[C('AS'), C('10D'), C('2C')], [C('KH')]],
      pistiPoints: [10, 0],
      lastCapturer: 1,
      turn: 0,
      deck: [],
    });
    const r = playCard(playCard(s, 0, '4S'), 1, '5S');
    expect(r.phase).toBe('handOver');
    // Oyuncu 1: KH + yerde kalan 9H, 4S, 5S = 4 kart; Oyuncu 0: 3 kart
    expect(r.lastHandScores![1].cards).toBe(4);
    expect(r.lastHandScores![1].majority).toBe(3);
    // Oyuncu 0: As 1 + Karo10 3 + Sinek2 2 + pisti 10 = 16
    expect(r.lastHandScores![0].total).toBe(16);
    expect(r.totals).toEqual([16, 3]);
  });

  it('kart sayisi esitse "en cok kart" puani kimseye verilmez', () => {
    const sc = scoreHand(cfg2, [[C('3S'), C('4S')], [C('5S'), C('6S')]], [0, 0]);
    expect(sc.map((x) => x.majority)).toEqual([0, 0]);
  });

  it('esli oyunda puanlar takim bazinda toplanir', () => {
    const sc = scoreHand({ players: 4, teams: true, target: 151 }, [[C('AS')], [C('AH')], [C('AD')], []], [10, 0, 0, 0]);
    expect(sc).toHaveLength(2);
    expect(sc[0].aces).toBe(2);
    expect(sc[0].pisti).toBe(10);
  });
});

describe('tam oyun simulasyonu (botlarla)', () => {
  const configs: PistiConfig[] = [
    { players: 2, teams: false, target: 101 },
    { players: 4, teams: true, target: 151 },
    { players: 4, teams: false, target: 101 },
  ];
  for (const config of configs) {
    it(`${config.players} oyuncu${config.teams ? ' esli' : ''}: oyunlar hatasiz biter, her elde 52 kart`, () => {
      for (let g = 0; g < 60; g++) {
        const rng = seeded(1000 + g);
        let s = newGame(config, rng);
        let guard = 0;
        while (s.phase !== 'gameOver') {
          if (s.phase === 'handOver') {
            const total = s.captured.flat().length;
            expect(total).toBe(52);
            const handSum = s.lastHandScores!.reduce((a, x) => a + x.total, 0);
            const pistiSum = s.lastHandScores!.reduce((a, x) => a + x.pisti, 0);
            // As 4 + Vale 4 + Karo10 3 + Sinek2 2 + (cogunluk 3 ya da 0) + pistiler
            expect([13, 16]).toContain(handSum - pistiSum);
            s = nextHand(s, rng);
            continue;
          }
          const card = chooseCard(s, s.turn, rng, g % 2 ? 'easy' : 'normal');
          s = playCard(s, s.turn, card.id);
          if (++guard > 5000) throw new Error('oyun bitmedi');
        }
        expect(s.winnerSide).not.toBeNull();
        expect(Math.max(...s.totals)).toBeGreaterThanOrEqual(config.target);
      }
    });
  }
});
