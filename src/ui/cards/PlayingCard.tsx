import { memo } from 'react';
import { isRed, type Card, type Rank, type Suit } from '../../games/cards';
import { useSettings } from '../../net/settings';
import { suitColor, suitPath, SuitGlyph } from './SuitIcon';
import { classicUrl, osmFaceUrl, useDeck } from './deck';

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
          <stop offset="0" style={{ stopColor: 'var(--back-1, #F27453)' }} />
          <stop offset="0.65" style={{ stopColor: 'var(--back-2, #C8432F)' }} />
          <stop offset="1" style={{ stopColor: 'var(--back-3, #8F2A1E)' }} />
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
        {/* Osmanli destesi: fildisi kagit + resim cercevesi kirpmasi */}
        <linearGradient id="osm-paper" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#FCF7EA" />
          <stop offset="1" stopColor="#EFE3C6" />
        </linearGradient>
        <clipPath id="osm-faceclip">
          <rect x="17" y="12" width="66" height="116" rx="2" />
        </clipPath>
        <clipPath id="ld-backclip">
          <rect x="4" y="4" width="92" height="132" rx="6.5" />
        </clipPath>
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

/* ---------- Resimli kartlar: tek, buyuk, kolay ayirt edilen portreler ---------- */
// Papaz (K): buyuk tac, gur sakal, kurk yaka, asa.
// Kiz (Q): ince tac, uzun sac, inci kolye, gul.
// Vale (J): tuylu sapka, sakalsiz genc yuz, kilic.

function Eyes({ lashes }: { lashes?: boolean }) {
  return (
    <g>
      <path d="M41.6 44.2 Q44 42.6 46.4 44.2" fill="none" stroke="#4A2E1F" strokeWidth="0.9" strokeLinecap="round" />
      <path d="M53.6 44.2 Q56 42.6 58.4 44.2" fill="none" stroke="#4A2E1F" strokeWidth="0.9" strokeLinecap="round" />
      <ellipse cx="44" cy="47.4" rx="1.5" ry="1.8" fill="#2B1E18" />
      <ellipse cx="56" cy="47.4" rx="1.5" ry="1.8" fill="#2B1E18" />
      <circle cx="44.5" cy="46.8" r="0.5" fill="#fff" />
      <circle cx="56.5" cy="46.8" r="0.5" fill="#fff" />
      {lashes && (
        <g stroke="#2B1E18" strokeWidth="0.7" strokeLinecap="round">
          <path d="M42.2 46 l-1.2 -0.9 M45.8 46 l1.2 -0.9 M54.2 46 l-1.2 -0.9 M57.8 46 l1.2 -0.9" />
        </g>
      )}
      <path d="M50 48 Q49 51.4 50.8 51.8" fill="none" stroke="#C99474" strokeWidth="0.8" strokeLinecap="round" />
      <circle cx="41.6" cy="51.6" r="2.3" fill="#EE9C8A" opacity="0.5" />
      <circle cx="58.4" cy="51.6" r="2.3" fill="#EE9C8A" opacity="0.5" />
    </g>
  );
}

function Portrait({ rank, suit }: { rank: 'J' | 'Q' | 'K'; suit: Suit }) {
  const p = FACE[suit];
  const robe = `url(#ld-robe-${p.robe})`;
  const hair = p.hair;

  // Govde (her uc figurde ortak)
  const body = (
    <g>
      <path d="M22 108 L22 95 C22 81 32 72.5 42 70 L58 70 C68 72.5 78 81 78 95 L78 108 Z" fill={robe} />
      <path d="M29 108 L31 88 M71 108 L69 88" stroke="#000" strokeOpacity="0.12" strokeWidth="1.4" />
    </g>
  );
  const neck = <path d="M44.5 58 L44.5 70 Q50 74 55.5 70 L55.5 58 Z" fill={SKIN_SHADE} />;
  const face = <ellipse cx="50" cy="48" rx="11.2" ry="12.8" fill={SKIN} />;

  if (rank === 'K') {
    return (
      <g>
        {body}
        {/* kurk yaka */}
        <path d="M30 76 Q50 92 70 76 L73 82 Q50 100 27 82 Z" fill="#FFFDF6" stroke="#E6DCC8" strokeWidth="0.6" />
        <g fill="#1E1E1E">
          {[33, 39, 45, 51, 57, 63, 68].map((x, i) => (
            <path key={x} d={`M${x} ${83 + (i % 2) * 2 + Math.abs(50 - x) * -0.08} l0.9 2.2 -0.9 -0.6 -0.9 0.6z`} />
          ))}
        </g>
        <path d="M50 92 L50 108" stroke={p.trim} strokeWidth="2.4" />
        <circle cx="50" cy="98" r="1.4" fill={p.trim} />
        <circle cx="50" cy="104" r="1.4" fill={p.trim} />
        {/* asa */}
        <path d="M70 108 L74 66" stroke="url(#ld-goldline)" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="74.2" cy="63" r="3.6" fill="url(#ld-goldline)" stroke={GOLD_DARK} strokeWidth="0.6" />
        <path d="M74.2 58.6 v-3.4 M72.6 57 h3.2" stroke={GOLD_DARK} strokeWidth="0.9" />
        {neck}
        {face}
        {/* sac yanlari */}
        <path d="M38.8 44 Q38 54 41 58 L41.5 45 Z M61.2 44 Q62 54 59 58 L58.5 45 Z" fill={hair} />
        <Eyes />
        {/* gur sakal + biyik */}
        <path d="M38.6 50 Q38.6 69 50 71.5 Q61.4 69 61.4 50 Q58 60.5 50 60.5 Q42 60.5 38.6 50 Z" fill={hair} />
        <path d="M43.2 56.4 Q50 52.8 56.8 56.4 Q53.6 58.6 50 57.4 Q46.4 58.6 43.2 56.4 Z" fill={hair} />
        <path d="M47.6 59.6 Q50 61 52.4 59.6" fill="none" stroke="#7A3A2A" strokeWidth="0.9" strokeLinecap="round" />
        {/* buyuk tac */}
        <path d="M36.6 38 L37.8 20 L44 28.5 L50 15.5 L56 28.5 L62.2 20 L63.4 38 Z" fill="url(#ld-goldline)" stroke={GOLD_DARK} strokeWidth="0.7" strokeLinejoin="round" />
        <rect x="36" y="35.5" width="28" height="5.6" rx="1.4" fill="url(#ld-goldline)" stroke={GOLD_DARK} strokeWidth="0.7" />
        <circle cx="37.8" cy="19.6" r="1.5" fill="#FFF6E0" />
        <circle cx="50" cy="15.2" r="1.7" fill="#FFF6E0" />
        <circle cx="62.2" cy="19.6" r="1.5" fill="#FFF6E0" />
        <circle cx="50" cy="38.3" r="1.9" fill={p.accent} />
        <circle cx="42.5" cy="38.3" r="1.3" fill={RED} />
        <circle cx="57.5" cy="38.3" r="1.3" fill={RED} />
        <path d="M50 24 l2.4 3.4 -2.4 3.4 -2.4 -3.4z" fill={p.accent} />
      </g>
    );
  }

  if (rank === 'Q') {
    return (
      <g>
        {/* uzun sac (arkada) */}
        <path d="M36.5 46 C35 30 43 32.5 50 32.5 C57 32.5 65 30 63.5 46 L67.5 80 L58.5 74.5 L57.5 58 L42.5 58 L41.5 74.5 L32.5 80 Z" fill={hair} />
        {body}
        {/* yuvarlak yaka + inci kolye */}
        <path d="M40 70.5 Q50 82 60 70.5" fill="none" stroke={p.trim} strokeWidth="2.2" />
        <g fill="#FFFDF6" stroke="#D8CDB9" strokeWidth="0.3">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const tt = i / 6;
            const x = 43 + tt * 14;
            const y = 72 + Math.sin(tt * Math.PI) * 4.6;
            return <circle key={i} cx={x} cy={y} r="1.25" />;
          })}
        </g>
        <path d="M50 77 l1.6 2.2 -1.6 2.2 -1.6 -2.2z" fill={p.accent} />
        {/* gul */}
        <path d="M62 107 Q63 98 64.5 90" stroke="#2E7D4F" strokeWidth="1.4" fill="none" />
        <path d="M63.4 98 q4 -3.4 6.2 -1.4 q-3 2.6 -6.2 1.4z" fill="#2E7D4F" />
        <circle cx="64.8" cy="88" r="4.6" fill="#D23A3A" />
        <path d="M62.2 88 q2.6 -3 5.2 0 q-2.6 2.4 -5.2 0z" fill="#A82424" />
        <circle cx="64.8" cy="87.6" r="1.3" fill="#F06A6A" />
        {neck}
        {face}
        <Eyes lashes />
        {/* dudak */}
        <path d="M47.2 56.4 Q50 58.8 52.8 56.4 Q50 57.2 47.2 56.4 Z" fill="#D2484C" stroke="#D2484C" strokeWidth="0.6" strokeLinejoin="round" />
        {/* kakul */}
        <path d="M38.4 47 Q39.5 34 50 34 Q60.5 34 61.6 47 Q58 40 52 39.4 Q46 40.6 44 38.6 Q41 42 38.4 47 Z" fill={hair} />
        {/* ince tac */}
        <path d="M39.5 36 L42 27 L46 32 L50 23.5 L54 32 L58 27 L60.5 36 Q50 33 39.5 36 Z" fill="url(#ld-goldline)" stroke={GOLD_DARK} strokeWidth="0.6" strokeLinejoin="round" />
        <circle cx="50" cy="23.4" r="1.6" fill={p.accent} />
        <circle cx="42" cy="27" r="1" fill="#FFF6E0" />
        <circle cx="58" cy="27" r="1" fill="#FFF6E0" />
        {/* kupe */}
        <circle cx="38.8" cy="53.6" r="1.4" fill="url(#ld-goldline)" />
        <circle cx="61.2" cy="53.6" r="1.4" fill="url(#ld-goldline)" />
      </g>
    );
  }

  // Vale
  return (
    <g>
      {/* kilic (arkada) */}
      <path d="M31.5 108 L25 64" stroke="#C9D1D6" strokeWidth="3" strokeLinecap="round" />
      <path d="M31.5 108 L25 64" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="0.8" />
      {body}
      {/* V yaka + dugmeler */}
      <path d="M41.5 70 L50 84 L58.5 70" fill="#FFF8EE" />
      <path d="M41.5 70 L50 84 L58.5 70" fill="none" stroke={p.trim} strokeWidth="2.2" strokeLinejoin="round" />
      {[89, 95, 101].map((y) => (
        <circle key={y} cx="50" cy={y} r="1.5" fill={p.trim} />
      ))}
      {/* kilic kabzasi (onde) */}
      <path d="M21.5 76.5 L33.5 74.5" stroke="url(#ld-goldline)" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M27.4 75.6 L28.6 84" stroke="#6E3B1F" strokeWidth="3" strokeLinecap="round" />
      <circle cx="28.8" cy="86" r="2" fill="url(#ld-goldline)" />
      {neck}
      {face}
      {/* kisa sac */}
      <path d="M38.8 46 Q38.4 53 40.6 56 L41.4 45 Z M61.2 46 Q61.6 53 59.4 56 L58.6 45 Z" fill={hair} />
      <Eyes />
      <path d="M46.6 56.2 Q50 59.2 53.4 56.2" fill="none" stroke="#8A4A3A" strokeWidth="1" strokeLinecap="round" />
      {/* uzun tuy */}
      <path d="M57 33 C64 20 72 14.5 81 11 C76 21 70 29 61.5 36.5 Z" fill="url(#ld-goldline)" stroke={GOLD_DARK} strokeWidth="0.5" />
      <path d="M59 34 C66 23 72.5 17 80 12" fill="none" stroke={GOLD_DARK} strokeWidth="0.6" />
      {/* sapka */}
      <path d="M36.5 43.5 Q37.5 28.5 51 28.5 Q64 29.5 64 41 Q50.5 35.5 36.5 43.5 Z" fill={robe} />
      <path d="M36.5 43.5 Q50.5 35.5 64 41" fill="none" stroke={p.trim} strokeWidth="2" />
      <circle cx="58.6" cy="36.4" r="1.8" fill={p.accent} />
    </g>
  );
}

const RANK_NAME: Record<'J' | 'Q' | 'K', string> = { J: 'J', Q: 'Q', K: 'K' };

function Face({ rank, suit, color }: { rank: 'J' | 'Q' | 'K'; suit: Suit; color: string }) {
  return (
    <g>
      <defs>
        <clipPath id={`ld-pclip-${rank}${suit}`}>
          <rect x="21" y="9" width="58" height="99" />
        </clipPath>
      </defs>
      <rect x="21" y="14" width="58" height="112" rx="6" fill={`url(#ld-panel-${suit})`} />
      <g clipPath={`url(#ld-pclip-${rank}${suit})`}>
        <Portrait rank={rank} suit={suit} />
      </g>
      {/* alt serit: buyuk harf + renk simgesi */}
      <rect x="21" y="107" width="58" height="19" rx="0" fill="url(#ld-goldline)" />
      <path d="M21 107 H79" stroke={GOLD_DARK} strokeWidth="0.8" />
      <SuitGlyph suit={suit} x={27} y={111} size={11} fill={color} />
      <SuitGlyph suit={suit} x={62} y={111} size={11} fill={color} />
      <text x="50" y="123" textAnchor="middle" fontSize="16" fontWeight="900" fill="#2A1C08" fontFamily="Georgia, 'Times New Roman', serif">
        {RANK_NAME[rank]}
      </text>
      <rect x="21" y="14" width="58" height="112" rx="6" fill="none" stroke="url(#ld-goldline)" strokeWidth="1.4" />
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
      {/* Varsayilan arka: Gemini gorseli. Magazadan baska arka secilince CSS gizler, cizim gorunur. */}
      <image className="pcard__backimg" href="/cards/back.webp" x="4" y="4" width="92" height="132" preserveAspectRatio="xMidYMid slice" clipPath="url(#ld-backclip)" />
      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="url(#ld-gloss)" />
      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="none" stroke="#7A2418" strokeOpacity="0.35" strokeWidth="1" />
    </svg>
  );
}

/** 2.5D kart: SVG, her boyutta net. Genislik CSS ile verilir, oran 5:7. */
export const PlayingCard = memo(function PlayingCard({ card, faceDown, className, title }: Props) {
  const deck = useDeck();
  const { settings } = useSettings();
  if (faceDown || !card) return <CardBack className={className} title={title} />;

  if (settings.easyColors) return <EasyCard card={card} className={className} title={title} />;
  if (deck === 'osmanli') return <OsmanliCard card={card} className={className} title={title} />;

  if (deck === 'classic') {
    return (
      <span className={`pcard pcard--img ${className ?? ''}`} role="img" aria-label={title ?? `${card.rank}${card.suit}`}>
        <img src={classicUrl(card)} alt="" draggable={false} decoding="async" />
      </span>
    );
  }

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

/* ---------- Osmanli destesi ----------
   Resimli kartlar (J/Q/K): Gemini portresi. Sayilar, aslar ve kose isaretleri kodla (hatasiz). */
const OSM_RED = '#A8231B';
const OSM_BLACK = '#1A2230';

const OsmanliCard = memo(function OsmanliCard({ card, className, title }: { card: Card; className?: string; title?: string }) {
  const color = isRed(card.suit) ? OSM_RED : OSM_BLACK;
  const isFace = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
  return (
    <svg className={`pcard pcard--osm ${className ?? ''}`} viewBox="0 0 100 140" role="img" aria-label={title ?? `${card.rank}${card.suit}`}>
      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="url(#osm-paper)" />
      {/* cift altin cizgi */}
      <rect x="3.4" y="3.4" width="93.2" height="133.2" rx="7" fill="none" stroke="url(#ld-goldline)" strokeWidth="0.9" />
      <rect x="5.4" y="5.4" width="89.2" height="129.2" rx="5.6" fill="none" stroke="url(#ld-goldline)" strokeOpacity="0.45" strokeWidth="0.45" />

      {isFace ? (
        <g>
          <image href={osmFaceUrl(card.rank, card.suit)} x="17" y="12" width="66" height="116" preserveAspectRatio="xMidYMid slice" clipPath="url(#osm-faceclip)" />
          <rect x="17" y="12" width="66" height="116" rx="2" fill="none" stroke="#8A6420" strokeWidth="0.8" />
        </g>
      ) : card.rank === 'A' ? (
        <OsmAce suit={card.suit} color={color} />
      ) : (
        <g>
          <OsmMedallion />
          <Pips rank={card.rank} suit={card.suit} color={color} />
        </g>
      )}

      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="url(#ld-gloss)" opacity="0.45" />
      <Index label={card.rank} suit={card.suit} color={color} />
      <g transform="rotate(180 50 70)">
        <Index label={card.rank} suit={card.suit} color={color} />
      </g>
      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="none" stroke="#C9B48A" strokeWidth="1" />
    </svg>
  );
});

/** Sayi kartlarinda ortada cok soluk altin rozet (Osmanli tezhip havasi). */
function OsmMedallion() {
  return (
    <g opacity="0.22" fill="none" stroke="#B4862F" strokeWidth="0.7">
      <circle cx="50" cy="70" r="22" />
      <circle cx="50" cy="70" r="18.5" strokeDasharray="1.2 2" />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d="M50 44 C53 48 53 51 50 54 C47 51 47 48 50 44 Z" transform={`rotate(${i * 45} 50 70)`} />
      ))}
    </g>
  );
}

/** As: altin tezhipli madalyon icinde buyuk sembol. */
function OsmAce({ suit, color }: { suit: Suit; color: string }) {
  const big = suit === 'S' ? 40 : 34;
  return (
    <g>
      <circle cx="50" cy="70" r="31" fill="#FFF9EC" stroke="url(#ld-goldline)" strokeWidth="1.6" />
      <circle cx="50" cy="70" r="27.5" fill="none" stroke="url(#ld-goldline)" strokeWidth="0.6" strokeDasharray="1.4 1.8" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d="M50 34 C52.6 37 52.6 39.4 50 41.6 C47.4 39.4 47.4 37 50 34 Z" fill="url(#ld-goldline)" opacity="0.85" transform={`rotate(${i * 30} 50 70)`} />
      ))}
      <SuitGlyph suit={suit} x={50 - big / 2} y={70 - big / 2} size={big} fill={color} />
    </g>
  );
}

/* ---------- Kolay secilen renkler ----------
   Sade beyaz kart, iri sayi ve sembol; dort sembolun dort ayri rengi var. Eldeki ust uste kartlarda kose isareti okunur. */
const EasyCard = memo(function EasyCard({ card, className, title }: { card: Card; className?: string; title?: string }) {
  const style = { fill: suitColor(card.suit) };
  const corner = (
    <g style={style}>
      <text x="17" y="32" textAnchor="middle" fontSize="34" fontWeight="900" fontFamily="'Segoe UI', system-ui, Roboto, Arial, sans-serif" letterSpacing={card.rank === '10' ? -4 : 0}>
        {card.rank}
      </text>
      <path d={suitPath(card.suit)} transform="translate(6 38) scale(0.22)" />
    </g>
  );
  return (
    <svg className={`pcard ${className ?? ''}`} viewBox="0 0 100 140" role="img" aria-label={title ?? `${card.rank}${card.suit}`}>
      <rect x="0.75" y="0.75" width="98.5" height="138.5" rx="9" fill="#FFFFFF" stroke="#8C8576" strokeWidth="1.2" />
      <path d={suitPath(card.suit)} style={style} transform="translate(37 62) scale(0.52)" />
      {corner}
    </svg>
  );
});
