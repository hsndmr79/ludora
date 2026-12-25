import { createContext, useContext } from 'react';

/**
 * Kart deseni secimi.
 * - ludora:  Ludora'nin ozgun destesi
 * - osmanli: Osmanli sarayi destesi (resimli kartlar Gemini ile cizildi, sayilar/semboller kodla)
 */
export type DeckStyle = 'osmanli' | 'ludora';
export const DECKS: readonly DeckStyle[] = ['osmanli', 'ludora'];
export const DEFAULT_DECK: DeckStyle = 'osmanli';

const KEY = 'ludora.deck';

export function loadDeck(): DeckStyle {
  try {
    // Listede olmayan kayit (or. kaldirilan 'classic') varsayilan desteye duser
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

let preloaded = false;
/** Oyun baslarken resimli kartlari onceden yukle (kart ilk atildiginda bos kalmasin). */
export function preloadCards() {
  if (preloaded) return;
  preloaded = true;
  for (const url of ['J', 'Q', 'K'].flatMap((r) => ['S', 'H', 'D', 'C'].map((s) => osmFaceUrl(r, s)))) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
  }
}

/** Osmanli destesi: resimli kart portresi (public/cards/osm/<rank><suit>.webp). */
export function osmFaceUrl(rank: string, suit: string): string {
  return `/cards/osm/${rank}${suit}.webp`;
}
