import type { Suit } from '../../games/cards';

// Kart renk simgeleri SVG yol olarak cizilir (yazi tipi/emoji farkliliklarindan etkilenmez). 100x100 kutu.
const PATHS: Record<Suit, string> = {
  H: 'M50 90 C22 68 6 52 6 33 C6 18 17 8 30 8 C40 8 46 14 50 22 C54 14 60 8 70 8 C83 8 94 18 94 33 C94 52 78 68 50 90 Z',
  D: 'M50 4 L86 50 L50 96 L14 50 Z',
  S: 'M50 4 C64 24 92 38 92 60 C92 74 81 82 69 82 C61 82 55 78 52 73 C53 83 57 90 65 96 L35 96 C43 90 47 83 48 73 C45 78 39 82 31 82 C19 82 8 74 8 60 C8 38 36 24 50 4 Z',
  C: 'M50 8 A19 19 0 1 1 49.9 8 Z M27 40 A19 19 0 1 1 26.9 40 Z M73 40 A19 19 0 1 1 72.9 40 Z M50 46 A12 12 0 1 1 49.9 46 Z M45 62 C45 80 41 89 33 96 L67 96 C59 89 55 80 55 62 Z',
};

export function suitPath(s: Suit) {
  return PATHS[s];
}

interface Props {
  suit: Suit;
  x: number;
  y: number;
  size: number;
  fill: string;
}

/** Renkler styles.css'te; "Kolay secilen renkler" ayari dort sembole dort ayri renk verir. */
export const suitColor = (s: Suit) => `var(--suit-${s})`;

/** SVG icinde kullanilir: (x,y) sol ust kose, size genislik. */
export function SuitGlyph({ suit, x, y, size, fill }: Props) {
  return <path d={PATHS[suit]} fill={fill} transform={`translate(${x} ${y}) scale(${size / 100})`} />;
}

/** Tek basina renk simgesi (HTML icinde): koz gostergesi, ihale paneli, poker vb. */
export function SuitMark({ suit, size = 18, className }: { suit: Suit; size?: number; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <path d={PATHS[suit]} style={{ fill: suitColor(suit) }} />
    </svg>
  );
}
