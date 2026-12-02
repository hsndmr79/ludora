import { memo, type ReactNode } from 'react';
import { isRed, type Card, type Rank, type Suit } from '../../games/cards';
import { SuitGlyph } from './SuitIcon';

/*
 * Ludora kart seti - ozgun cizim, 2.5D gorunum.
 * viewBox 100x140. Tum gradyan/desenler <CardDefs/> icinde bir kez tanimlanir.
 */

const RED = '#C42F26';
const BLACK = '#18242B';
const GOLD = '#D9AE4F';
const GOLD_DARK = '#A4772A';
const SKIN = '#F4D2B3';
const SKIN_SHADE = '#E2B590';

interface FacePalette {
  robe: string;
  trim: string;
  hair: string;
  accent: string;
}

const FACE: Record<Suit, FacePalette> = {
  H: { robe: 'H', trim: GOLD, hair: '#6E3B1F', accent: '#2E6B8C' },
  D: { robe: 'D', trim: GOLD, hair: '#B9772F', accent: '#2E8066' },
  S: { robe: 'S', trim: GOLD, hair: '#2A1D17', accent: '#C9473A' },
  C: { robe: 'C', trim: GOLD, hair: '#4B2D1B', accent: '#C9473A' },
};

export function CardDefs() {
  const robes: [Suit, string, string][] = [
    ['H', '#E0553F', '#A82A22'],
    ['D', '#F0894A', '#C8572A'],
    ['S', '#3576A0', '#1C405A'],
    ['C', '#2F8C6E', '#1B5444'],
  ];
  const panels: [Suit, string, string][] = [
    ['H', '#FFF3EA', '#F5D6C8'],
    ['D', '#FFF6E8', '#F4DDBF'],
    ['S', '#F0F5F6', '#D2E0E4'],
    ['C', '#F1F6EF', '#D3E5D6'],
  ];
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ld-face" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#FFFEFA" />
          <stop offset="1" stopColor="#F3EADA" />
        </linearGradient>
        <linearGradient id="ld-gloss" x1="0" y1="0" x2="0.8" y2="0.8">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.55" />
          <stop offset="0.35" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="ld-back" cx="0.5" cy="0.45" r="0.75">
          <stop offset="0" stopColor="#F27453" />
          <stop offset="0.65" stopColor="#C8432F" />
          <stop offset="1" stopColor="#8F2A1E" />
        </radialGradient>
        <radialGradient id="ld-medal" cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#FFF8EC" />
          <stop offset="1" stopColor="#EBD3AE" />
        </radialGradient>
        <linearGradient id="ld-goldline" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F3D58A" />
          <stop offset="0.5" stopColor="#D9AE4F" />
          <stop offset="1" stopColor="#B4862F" />
        </linearGradient>
        <pattern id="ld-backpat" width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M5 0.6 L9.4 5 L5 9.4 L0.6 5 Z" fill="none" stroke="#FFE7D6" strokeOpacity="0.35" strokeWidth="0.7" />
          <circle cx="5" cy="5" r="0.9" fill="#FFE7D6" fillOpacity="0.45" />
        </pattern>
        {robes.map(([s, a, b]) => (
          <linearGradient key={s} id={`ld-robe-${s}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={a} />
            <stop offset="1" stopColor={b} />
          </linearGradient>
        ))}
        {panels.map(([s, a, b]) => (
          <linearGradient key={s} id={`ld-panel-${s}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={a} />
            <stop offset="0.5" stopColor={b} />
            <stop offset="1" stopColor={a} />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}

/* ---------- Sembol dizilimi (klasik) ---------- */
const L = 31;
const M = 50;
const R = 69;
const T = 30;
const B = 110;
const ROW4 = [30, 56.7, 83.3, 110];

const PIPS: Record<string, [number, number][]> = {
  '2': [[M, T], [M, B]],
  '3': [[M, T], [M, 70], [M, B]],
  '4': [[L, T], [R, T], [L, B], [R, B]],
  '5': [[L, T], [R, T], [M, 70], [L, B], [R, B]],
  '6': [[L, T], [R, T], [L, 70], [R, 70], [L, B], [R, B]],
  '7': [[L, T], [R, T], [M, 50], [L, 70], [R, 70], [L, B], [R, B]],
  '8': [[L, T], [R, T], [M, 50], [L, 70], [R, 70], [M, 90], [L, B], [R, B]],
  '9': [...ROW4.flatMap((y) => [[L, y], [R, y]] as [number, number][]), [M, 70]],
  '10': [...ROW4.flatMap((y) => [[L, y], [R, y]] as [number, number][]), [M, 43.3], [M, 96.7]],
};

function Pips({ rank, suit, color }: { rank: Rank; suit: Suit; color: string }) {
  const pts = PIPS[rank] ?? [];
  const size = rank === '10' || rank === '9' ? 15 : 17;
  return (
    <g>
      {pts.map(([x, y], i) => (
        <g key={i} transform={y > 70.5 ? `rotate(180 ${x} ${y})` : undefined}>
          <SuitGlyph suit={suit} x={x - size / 2} y={y - size / 2} size={size} fill={color} />
        </g>
      ))}
    </g>
  );
}

/* ---------- As ---------- */
function Ace({ suit, color }: { suit: Suit; color: string }) {
  const big = suit === 'S' ? 46 : 40;
  return (
    <g>
      <circle cx="50" cy="70" r="30" fill="none" stroke="url(#ld-goldline)" strokeWidth="1.2" opacity="0.9" />
      <circle cx="50" cy="70" r="26.5" fill="none" stroke={color} strokeOpacity="0.18" strokeWidth="0.8" strokeDasharray="1.5 2.2" />
      {[0, 90, 180, 270].map((a) => (
        <path key={a} d="M50 37 l2.2 3.2 -2.2 3.2 -2.2 -3.2z" fill="url(#ld-goldline)" transform={`rotate(${a} 50 70)`} />
      ))}
      <SuitGlyph suit={suit} x={50 - big / 2} y={70 - big / 2} size={big} fill={color} />
    </g>
  );
}

/* ---------- Resimli kartlar (cift basli ozgun figurler) ---------- */
function FigureHalf({ rank, suit }: { rank: 'J' | 'Q' | 'K'; suit: Suit }) {
  const p = FACE[suit];
  const robe = `url(#ld-robe-${p.robe})`;
  const hair = p.hair;
  let back: ReactNode = null;
  let head: ReactNode = null;

  if (rank === 'Q') {
    back = <path d="M40.5 37 C40 26 45.5 25.5 50 25.5 C54.5 25.5 60 26 59.5 37 L62 55 L55.5 52 L55 42 L45 42 L44.5 52 L38 55 Z" fill={hair} />;
    head = (
      <g>
        <path d="M42 31.5 L43.6 25.5 L46.8 29 L50 22.5 L53.2 29 L56.4 25.5 L58 31.5 Q50 28.6 42 31.5 Z" fill="url(#ld-goldline)" stroke={GOLD_DARK} strokeWidth="0.5" />
        <circle cx="50" cy="25.6" r="1.3" fill={p.accent} />
        <path d="M42.5 33 Q44 28.5 50 28.5 Q56 28.5 57.5 33 Q53 31 50 31 Q47 31 42.5 33 Z" fill={hair} />
      </g>
    );
  } else if (rank === 'K') {
    head = (
      <g>
        <path d="M41.6 38 Q42 50.5 50 51.5 Q58 50.5 58.4 38 Q55.5 45.5 50 45.5 Q44.5 45.5 41.6 38 Z" fill={hair} />
        <path d="M46 43.6 Q50 41.8 54 43.6 Q50 44.6 46 43.6 Z" fill={hair} />
        <path d="M40.8 32 L42 21.5 L46 27 L50 19 L54 27 L58 21.5 L59.2 32 Z" fill="url(#ld-goldline)" stroke={GOLD_DARK} strokeWidth="0.5" strokeLinejoin="round" />
        <rect x="40.6" y="30.6" width="18.8" height="3.4" rx="1" fill="url(#ld-goldline)" stroke={GOLD_DARK} strokeWidth="0.5" />
        <circle cx="50" cy="32.3" r="1.2" fill={p.accent} />
        <circle cx="45" cy="32.3" r="0.9" fill="#FFF6E0" />
        <circle cx="55" cy="32.3" r="0.9" fill="#FFF6E0" />
      </g>
    );
  } else {
    head = (
      <g>
        <path d="M41.5 35 Q41 41 43.2 43 L43.4 35.5 Z M58.5 35 Q59 41 56.8 43 L56.6 35.5 Z" fill={hair} />
        <path d="M39 33.5 Q40.5 23 51.5 23.5 Q62 24.5 61.2 32 Q50.5 29 39 33.5 Z" fill={robe} />
        <path d="M39 33.5 Q50.5 29 61.2 32" fill="none" stroke={p.trim} strokeWidth="1.2" />
        <path d="M57 27 C62 19 67 16.5 72 14.5 C68.5 20 64.5 24.5 59 28.5 Z" fill={p.trim} />
        <path d="M58 27.6 C63 21 67 18 71 15.5" fill="none" stroke={GOLD_DARK} strokeWidth="0.5" />
      </g>
    );
  }

  return (
    <g>
      {/* govde */}
      <path d="M17 70 C19 58 29.5 51.5 41 50 L59 50 C70.5 51.5 81 58 83 70 Z" fill={robe} />
      <path d="M41 50 L50 63 L59 50" fill="none" stroke={p.trim} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M24 61 Q50 54 76 61" fill="none" stroke={p.trim} strokeWidth="1" strokeOpacity="0.7" strokeDasharray="0.1 2.6" strokeLinecap="round" />
      {rank === 'K' && <path d="M17.5 69 L82.5 69" stroke="#FFF6E8" strokeWidth="2.4" strokeDasharray="2 2" />}
      {rank === 'Q' && (
        <g transform="translate(64 59)">
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx="0" cy="-2.6" rx="1.5" ry="2.6" fill="#FFF3EA" transform={`rotate(${a})`} />
          ))}
          <circle r="1.3" fill={GOLD} />
        </g>
      )}
      {rank === 'J' && <path d="M31 55 L36 66" stroke={p.trim} strokeWidth="2.2" strokeLinecap="round" />}
      {back}
      {/* boyun + bas */}
      <rect x="46.2" y="43" width="7.6" height="8.5" rx="2" fill={SKIN_SHADE} />
      <ellipse cx="50" cy="38.5" rx="8.6" ry="9.6" fill={SKIN} />
      <circle cx="46.8" cy="38.6" r="1.05" fill="#2B1E18" />
      <circle cx="53.2" cy="38.6" r="1.05" fill="#2B1E18" />
      <circle cx="45.2" cy="41.6" r="1.7" fill="#EA9A88" opacity="0.55" />
      <circle cx="54.8" cy="41.6" r="1.7" fill="#EA9A88" opacity="0.55" />
      {rank !== 'K' && <path d="M47.6 43.2 Q50 45 52.4 43.2" fill="none" stroke="#8A4A3A" strokeWidth="0.9" strokeLinecap="round" />}
      {head}
    </g>
  );
}

function Face({ rank, suit, color }: { rank: 'J' | 'Q' | 'K'; suit: Suit; color: string }) {
  return (
    <g>
      <rect x="21" y="14" width="58" height="112" rx="6" fill={`url(#ld-panel-${suit})`} />
      <g transform="translate(50 70) scale(0.86 1) translate(-50 -70)">
        <FigureHalf rank={rank} suit={suit} />
        <g transform="rotate(180 50 70)">
          <FigureHalf rank={rank} suit={suit} />
        </g>
      </g>
      <path d="M22.5 70 H77.5" stroke="url(#ld-goldline)" strokeWidth="0.9" />
      <SuitGlyph suit={suit} x={24} y={17.5} size={9} fill={color} />
      <g transform="rotate(180 50 70)">
        <SuitGlyph suit={suit} x={24} y={17.5} size={9} fill={color} />
      </g>
      <rect x="21" y="14" width="58" height="112" rx="6" fill="none" stroke="url(#ld-goldline)" strokeWidth="1.3" />
    </g>
  );
}

/* ---------- Kose isaretleri ---------- */
function Index({ label, suit, color }: { label: string; suit: Suit; color: string }) {
  const ten = label.length > 1;
  return (
    <g>
      <text
        x="10.5"
        y="20.5"
        textAnchor="middle"
        fontSize={ten ? 16.5 : 19}
        fontWeight="900"
        fill={color}
        fontFamily="'Segoe UI', system-ui, Roboto, Arial, sans-serif"
        letterSpacing={ten ? -1.6 : 0}
      >
        {label}
      </text>
      <SuitGlyph suit={suit} x={4.5} y={24} size={12} fill={color} />
    </g>
  );
}

interface Props {
  card?: Card | null;
  faceDown?: boolean;
  className?: string;
  title?: string;
}

function CardBack({ className, title }: { className?: string; title?: string }) {
  return (
    <svg className={`pcard ${className ?? ''}`} viewBox="0 0 100 140" role="img" aria-label={title ?? 'card'}>
      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="#FFF8EE" />
      <rect x="4" y="4" width="92" height="132" rx="6.5" fill="url(#ld-back)" />
      <rect x="4" y="4" width="92" height="132" rx="6.5" fill="url(#ld-backpat)" />
      <rect x="8" y="8" width="84" height="124" rx="4.5" fill="none" stroke="url(#ld-goldline)" strokeWidth="1.2" />
      <rect x="10.5" y="10.5" width="79" height="119" rx="3" fill="none" stroke="#FFE7D6" strokeOpacity="0.45" strokeWidth="0.6" />
      {/* madalyon */}
      <g transform="translate(50 70)">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M0 -27 C4 -22 4 -18 0 -14 C-4 -18 -4 -22 0 -27 Z" fill="#FFE7D6" fillOpacity="0.5" transform={`rotate(${i * 30})`} />
        ))}
        <circle r="15" fill="url(#ld-medal)" stroke="url(#ld-goldline)" strokeWidth="1.6" />
        <circle r="11.5" fill="none" stroke="#C8432F" strokeOpacity="0.35" strokeWidth="0.7" />
        <path d="M-5 -8 h4.6 v11.6 h6.4 v4.4 h-11 z" fill="#C8432F" stroke="#C8432F" strokeWidth="1.2" strokeLinejoin="round" />
      </g>
      {[
        [14, 14],
        [86, 14],
        [14, 126],
        [86, 126],
      ].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 3.2} L${x + 3.2} ${y} L${x} ${y + 3.2} L${x - 3.2} ${y} Z`} fill="url(#ld-goldline)" />
      ))}
      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="url(#ld-gloss)" />
      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="none" stroke="#7A2418" strokeOpacity="0.35" strokeWidth="1" />
    </svg>
  );
}

/** 2.5D kart: SVG, her boyutta net. Genislik CSS ile verilir, oran 5:7. */
export const PlayingCard = memo(function PlayingCard({ card, faceDown, className, title }: Props) {
  if (faceDown || !card) return <CardBack className={className} title={title} />;

  const color = isRed(card.suit) ? RED : BLACK;
  const label = card.rank;
  const isFace = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';

  return (
    <svg className={`pcard ${className ?? ''}`} viewBox="0 0 100 140" role="img" aria-label={title ?? `${label}${card.suit}`}>
      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="url(#ld-face)" />
      <rect x="3.5" y="3.5" width="93" height="133" rx="7" fill="none" stroke="url(#ld-goldline)" strokeOpacity="0.55" strokeWidth="0.7" />

      {isFace ? (
        <Face rank={card.rank as 'J' | 'Q' | 'K'} suit={card.suit} color={color} />
      ) : card.rank === 'A' ? (
        <Ace suit={card.suit} color={color} />
      ) : (
        <Pips rank={card.rank} suit={card.suit} color={color} />
      )}

      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="url(#ld-gloss)" opacity="0.6" />

      <Index label={label} suit={card.suit} color={color} />
      <g transform="rotate(180 50 70)">
        <Index label={label} suit={card.suit} color={color} />
      </g>

      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="none" stroke="#CDBD9F" strokeWidth="1" />
    </svg>
  );
});
