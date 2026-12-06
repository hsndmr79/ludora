import { createContext, useContext } from 'react';
import type { Card } from '../../games/cards';

/**
 * Kart deseni secimi.
 * - classic: Klasik Ingiliz/Amerikan deste - Chris Aguilar, LGPL-3.0 (bkz. THIRD_PARTY_NOTICES.md)
 * - ludora:  Ludora'nin ozgun destesi
 * - osmanli: Osmanli sarayi destesi (resimli kartlar Gemini ile cizildi, sayilar/semboller kodla)
 */
export type DeckStyle = 'osmanli' | 'classic' | 'ludora';
export const DECKS: readonly DeckStyle[] = ['osmanli', 'classic', 'ludora'];
export const DEFAULT_DECK: DeckStyle = 'osmanli';

const KEY = 'ludora.deck';

export function loadDeck(): DeckStyle {
  try {
    const v = localStorage.getItem(KEY);
    return v && (DECKS as readonly string[]).includes(v) ? (v as DeckStyle) : DEFAULT_DECK;
  } catch {
    return DEFAULT_DECK;
  }
}

export function saveDeck(d: DeckStyle) {
  try {
    localStorage.setItem(KEY, d);
  } catch {
    /* gizli sekme vb. */
  }
}

export const DeckContext = createContext<DeckStyle>(DEFAULT_DECK);
export const useDeck = () => useContext(DeckContext);

// Klasik kart gorselleri (Vite derlemede dosyalari kopyalar ve onbellege uygun adlar verir)
const files = import.meta.glob('../../assets/cards/classic/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const RANK_NUM: Record<string, string> = { A: '1', J: '11', Q: '12', K: '13' };

export function classicUrl(card: Card): string {
  const num = RANK_NUM[card.rank] ?? card.rank;
  return files[`../../assets/cards/classic/${num}${card.suit.toLowerCase()}.svg`];
}

let preloaded = false;
/** Oyun baslarken tum kartlari onceden yukle (kart ilk atildiginda bos kalmasin). */
export function preloadClassic() {
  if (preloaded) return;
  preloaded = true;
  const osm = ['J', 'Q', 'K'].flatMap((r) => ['S', 'H', 'D', 'C'].map((s) => osmFaceUrl(r, s)));
  for (const url of [...osm, ...Object.values(files)]) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
  }
}

/** Osmanli destesi: resimli kart portresi (public/cards/osm/<rank><suit>.webp). */
export function osmFaceUrl(rank: string, suit: string): string {
  return `/cards/osm/${rank}${suit}.webp`;
}
