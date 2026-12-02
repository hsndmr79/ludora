// Ortak 52'lik iskambil destesi (Pisti ve ileride diger kart oyunlari icin).

export type Suit = 'S' | 'H' | 'D' | 'C'; // Maca, Kupa, Karo, Sinek
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface Card {
  id: string; // ornek: "10D"
  suit: Suit;
  rank: Rank;
}

export const SUITS: Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const isRed = (s: Suit) => s === 'H' || s === 'D';

/** [0,1) araliginda sayi ureten rastgele sayi kaynagi. Sunucuda guvenli kaynak verilir. */
export type Rng = () => number;

/** Tarayicinin guvenli rastgele sayi ureteci (Math.random yerine). */
export const cryptoRng: Rng = () => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 0x1_0000_0000;
};

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ id: rank + suit, suit, rank });
  return deck;
}

/** Fisher-Yates karistirma; yeni dizi dondurur. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
