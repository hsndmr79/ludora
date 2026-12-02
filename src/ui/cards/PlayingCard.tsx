import { memo } from 'react';
import { isRed, type Card } from '../../games/cards';
import { SuitGlyph } from './SuitIcon';

const RED = '#C2362B';
const BLACK = '#1C2A28';
const GOLD = '#C9973A';

/** Tum kartlarin ortak gradyan/desen tanimlari - uygulamada bir kez yerlestirilir. */
export function CardDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <linearGradient id="ld-face" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#FFFDF8" />
          <stop offset="1" stopColor="#F1E7D6" />
        </linearGradient>
        <linearGradient id="ld-back" x1="0" y1="0" x2="0.5" y2="1">
          <stop offset="0" stopColor="#F58566" />
          <stop offset="1" stopColor="#C94A33" />
        </linearGradient>
        <pattern id="ld-lattice" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0H9M0 0V9" stroke="#FFE9DC" strokeOpacity="0.35" strokeWidth="1.4" fill="none" />
        </pattern>
        <linearGradient id="ld-panel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F7EEDF" />
          <stop offset="1" stopColor="#EADBC2" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const LABEL: Record<string, string> = { A: 'A', J: 'J', Q: 'Q', K: 'K' };

/** Resimli kartlar icin sade, ozgun amblemler (taç, cicek, tuy). */
function FaceEmblem({ rank, color }: { rank: 'J' | 'Q' | 'K'; color: string }) {
  if (rank === 'K')
    return (
      <g>
        <path d="M30 62 L34 44 L42 54 L50 38 L58 54 L66 44 L70 62 Z" fill={GOLD} stroke="#9C7022" strokeWidth="1.2" strokeLinejoin="round" />
        <rect x="30" y="62" width="40" height="6" rx="2" fill={GOLD} stroke="#9C7022" strokeWidth="1.2" />
        <circle cx="50" cy="38" r="3" fill={color} />
      </g>
    );
  if (rank === 'Q')
    return (
      <g>
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx="50" cy="44" rx="6" ry="11" fill={color} opacity="0.85" transform={`rotate(${a} 50 54)`} />
        ))}
        <circle cx="50" cy="54" r="6" fill={GOLD} />
      </g>
    );
  return (
    <g>
      <path d="M50 34 C60 44 62 58 52 72 C50 62 44 54 38 50 C44 48 48 42 50 34 Z" fill={color} opacity="0.9" />
      <path d="M50 36 C51 50 50 62 52 72" stroke={GOLD} strokeWidth="2" fill="none" />
    </g>
  );
}

interface Props {
  card?: Card | null;
  /** Kapali kart (arkasi gorunur) */
  faceDown?: boolean;
  className?: string;
  title?: string;
}

/** 2.5D kart: SVG, her boyutta net. Genislik CSS ile verilir, oran 5:7. */
export const PlayingCard = memo(function PlayingCard({ card, faceDown, className, title }: Props) {
  if (faceDown || !card) {
    return (
      <svg className={`pcard ${className ?? ''}`} viewBox="0 0 100 140" role="img" aria-label={title ?? 'card'}>
        <rect x="1" y="1" width="98" height="138" rx="9" fill="url(#ld-back)" />
        <rect x="8" y="8" width="84" height="124" rx="5" fill="url(#ld-lattice)" stroke="#FFF1E6" strokeOpacity="0.8" strokeWidth="2" />
        <path d="M43 52 h10 v28 h14 v10 h-24 z" fill="#FFF1E6" opacity="0.9" />
        <rect x="1" y="1" width="98" height="138" rx="9" fill="none" stroke="#8E3424" strokeOpacity="0.35" strokeWidth="1.5" />
      </svg>
    );
  }

  const color = isRed(card.suit) ? RED : BLACK;
  const label = LABEL[card.rank] ?? card.rank;
  const isFace = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
  const small = label.length > 1 ? 17 : 20;

  return (
    <svg className={`pcard ${className ?? ''}`} viewBox="0 0 100 140" role="img" aria-label={title ?? `${label}${card.suit}`}>
      <rect x="1" y="1" width="98" height="138" rx="9" fill="url(#ld-face)" stroke="#D6C8AE" strokeWidth="1.5" />

      {/* Sol ust kose */}
      <text x="12" y="24" textAnchor="middle" fontSize={small} fontWeight="800" fill={color} fontFamily="system-ui, sans-serif" letterSpacing={label.length > 1 ? -1.5 : 0}>
        {label}
      </text>
      <SuitGlyph suit={card.suit} x={5} y={28} size={14} fill={color} />

      {/* Sag alt kose (ters) */}
      <g transform="rotate(180 50 70)">
        <text x="12" y="24" textAnchor="middle" fontSize={small} fontWeight="800" fill={color} fontFamily="system-ui, sans-serif" letterSpacing={label.length > 1 ? -1.5 : 0}>
          {label}
        </text>
        <SuitGlyph suit={card.suit} x={5} y={28} size={14} fill={color} />
      </g>

      {isFace ? (
        <g>
          <rect x="22" y="22" width="56" height="96" rx="6" fill="url(#ld-panel)" stroke={color} strokeOpacity="0.35" strokeWidth="1.5" />
          <g transform="translate(0 -2)">
            <FaceEmblem rank={card.rank as 'J' | 'Q' | 'K'} color={color} />
          </g>
          <text x="50" y="104" textAnchor="middle" fontSize="30" fontWeight="800" fill={color} fontFamily="Georgia, 'Times New Roman', serif">
            {label}
          </text>
        </g>
      ) : card.rank === 'A' ? (
        <SuitGlyph suit={card.suit} x={22} y={42} size={56} fill={color} />
      ) : (
        <SuitGlyph suit={card.suit} x={28} y={48} size={44} fill={color} />
      )}
    </svg>
  );
});
