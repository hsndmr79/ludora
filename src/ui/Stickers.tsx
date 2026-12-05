// Ludora'ya ozel hareketli emojiler (cikartmalar): kodla cizilmis kahvehane karakterleri.
// Tek SVG + CSS animasyonu (filtre yok, telefon icin hafif). Masada tepki olarak gonderilir.

export const STICKERS = ['vur', 'biyik', 'tespih', 'cay', 'opucuk', 'zar', 'dans', 'terle'] as const;
export type StickerId = (typeof STICKERS)[number];

const SKIN = '#f2c49a';
const SKIN_D = '#d99a6c';
const HAIR = '#3a2a20';

function Face({ mood, blush = false, red = false }: { mood: 'angry' | 'happy' | 'calm' | 'puff' | 'kiss' | 'grin' | 'nervous'; blush?: boolean; red?: boolean }) {
  const skin = red ? '#ef8a6a' : SKIN;
  return (
    <g>
      {/* kulaklar, bas */}
      <ellipse cx="17" cy="38" rx="4" ry="6" fill={SKIN_D} />
      <ellipse cx="63" cy="38" rx="4" ry="6" fill={SKIN_D} />
      <ellipse cx="40" cy="38" rx="23" ry="25" fill={skin} />
      {/* sac (yanlarda, kel tepe) */}
      <path d="M18 30 C18 18 26 12 32 12 C26 16 24 22 24 30 Z" fill={HAIR} />
      <path d="M62 30 C62 18 54 12 48 12 C54 16 56 22 56 30 Z" fill={HAIR} />
      {/* kaslar */}
      {mood === 'angry' ? (
        <>
          <path d="M27 28 L36 32" stroke={HAIR} strokeWidth="3" strokeLinecap="round" />
          <path d="M53 28 L44 32" stroke={HAIR} strokeWidth="3" strokeLinecap="round" />
        </>
      ) : mood === 'nervous' ? (
        <>
          <path d="M27 30 L36 27" stroke={HAIR} strokeWidth="3" strokeLinecap="round" />
          <path d="M53 30 L44 27" stroke={HAIR} strokeWidth="3" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M27 28 Q31 25 36 28" fill="none" stroke={HAIR} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M44 28 Q49 25 53 28" fill="none" stroke={HAIR} strokeWidth="2.6" strokeLinecap="round" />
        </>
      )}
      {/* gozler */}
      {mood === 'happy' || mood === 'grin' ? (
        <>
          <path d="M28 36 Q31.5 32 35 36" fill="none" stroke="#2a1a10" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M45 36 Q48.5 32 52 36" fill="none" stroke="#2a1a10" strokeWidth="2.4" strokeLinecap="round" />
        </>
      ) : mood === 'kiss' || mood === 'puff' ? (
        <>
          <path d="M28 35 Q31.5 37 35 35" fill="none" stroke="#2a1a10" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M45 35 Q48.5 37 52 35" fill="none" stroke="#2a1a10" strokeWidth="2.4" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="31.5" cy="35" r="2.8" fill="#2a1a10" />
          <circle cx="48.5" cy="35" r="2.8" fill="#2a1a10" />
          <circle cx="32.3" cy="34.2" r="0.9" fill="#fff" />
          <circle cx="49.3" cy="34.2" r="0.9" fill="#fff" />
        </>
      )}
      {/* burun */}
      <path d="M40 36 Q44 44 39 46" fill="none" stroke={SKIN_D} strokeWidth="2.4" strokeLinecap="round" />
      {(blush || mood === 'kiss') && (
        <>
          <ellipse cx="26" cy="44" rx="4" ry="2.4" fill="#ff8a8a" opacity="0.55" />
          <ellipse cx="54" cy="44" rx="4" ry="2.4" fill="#ff8a8a" opacity="0.55" />
        </>
      )}
      {mood === 'puff' && (
        <>
          <circle cx="27" cy="47" r="5" fill={skin} stroke={SKIN_D} strokeWidth="0.8" />
          <circle cx="53" cy="47" r="5" fill={skin} stroke={SKIN_D} strokeWidth="0.8" />
        </>
      )}
      {/* agiz */}
      {mood === 'angry' && <path d="M33 55 Q40 51 47 55" fill="none" stroke="#5a1a10" strokeWidth="2.6" strokeLinecap="round" />}
      {mood === 'happy' && <path d="M32 52 Q40 61 48 52 Z" fill="#7a2418" />}
      {mood === 'grin' && (
        <>
          <path d="M31 51 Q40 62 49 51 Z" fill="#7a2418" />
          <path d="M33 52 L47 52 L46 54 L34 54 Z" fill="#fff" />
        </>
      )}
      {mood === 'calm' && <path d="M34 54 Q40 57 46 54" fill="none" stroke="#5a1a10" strokeWidth="2.4" strokeLinecap="round" />}
      {mood === 'kiss' && <ellipse cx="40" cy="54" rx="3" ry="3.6" fill="#c2343a" />}
      {mood === 'puff' && <circle cx="40" cy="54" r="2.2" fill="#5a1a10" />}
      {mood === 'nervous' && <path d="M33 55 Q36 52 40 55 Q44 58 47 55" fill="none" stroke="#5a1a10" strokeWidth="2.4" strokeLinecap="round" />}
    </g>
  );
}

/** Kalin bıyık (usta). */
function Mustache({ curl = false }: { curl?: boolean }) {
  return (
    <g className={curl ? 'stk-curl' : undefined}>
      <path d="M40 47 C34 44 27 45 23 50 C27 49 32 51 40 50 C48 51 53 49 57 50 C53 45 46 44 40 47 Z" fill={HAIR} />
      {curl && (
        <>
          <path d="M23 50 C19 50 18 46 21 45" fill="none" stroke={HAIR} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M57 50 C61 50 62 46 59 45" fill="none" stroke={HAIR} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
    </g>
  );
}

function Art({ id }: { id: StickerId }) {
  switch (id) {
    case 'vur':
      return (
        <>
          <g className="stk-shake">
            <Face mood="angry" red />
            <Mustache />
          </g>
          <rect x="4" y="70" width="72" height="8" rx="3" fill="#7a4824" />
          <g className="stk-bang">
            <circle cx="64" cy="62" r="9" fill={SKIN} stroke={SKIN_D} strokeWidth="1.2" />
            <path d="M58 58 h12 M58 62 h12 M58 66 h12" stroke={SKIN_D} strokeWidth="1" />
          </g>
          <g className="stk-burst" stroke="#ffcf3a" strokeWidth="2.4" strokeLinecap="round">
            <path d="M50 72 l-6 -4 M78 72 l4 -5 M64 79 v4" />
          </g>
        </>
      );
    case 'biyik':
      return (
        <>
          <Face mood="happy" blush />
          <Mustache curl />
          <circle className="stk-finger" cx="64" cy="48" r="5" fill={SKIN} stroke={SKIN_D} strokeWidth="1" />
        </>
      );
    case 'tespih':
      return (
        <>
          <Face mood="calm" />
          <Mustache />
          <g className="stk-swing">
            <path d="M40 64 m-10 0 a10 8 0 1 0 20 0 a10 8 0 1 0 -20 0" fill="none" stroke="#7a3b12" strokeWidth="0.8" />
            {Array.from({ length: 11 }, (_, i) => {
              const a = (i / 11) * Math.PI * 2;
              return <circle key={i} cx={40 + Math.cos(a) * 10} cy={64 + Math.sin(a) * 8} r="2.3" fill={i % 2 ? '#a8471c' : '#c25a22'} />;
            })}
            <path d="M40 72 v6" stroke="#7a3b12" strokeWidth="1.4" />
            <circle cx="40" cy="79" r="2" fill="#e2b85a" />
          </g>
        </>
      );
    case 'cay':
      return (
        <>
          <Face mood="puff" />
          <Mustache />
          <g transform="translate(52 52)">
            <path d="M0 0 C0 6 3 8 3 11 C3 14 0 16 1 20 L13 20 C14 16 11 14 11 11 C11 8 14 6 14 0 Z" fill="#c2401c" stroke="#fff" strokeWidth="1" />
            <ellipse cx="7" cy="22" rx="11" ry="2.6" fill="#d8443a" />
          </g>
          <g className="stk-steam" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.85">
            <path d="M56 46 q3 -4 0 -8" />
            <path d="M62 46 q3 -4 0 -8" />
          </g>
        </>
      );
    case 'opucuk':
      return (
        <>
          <Face mood="kiss" />
          <Mustache />
          <g className="stk-tile">
           <g transform="translate(50 40) rotate(12)">
            <rect x="0" y="0" width="16" height="22" rx="3" fill="#fffaf0" stroke="#c9b086" strokeWidth="1.2" />
            <text x="8" y="15" fontSize="11" fontWeight="900" textAnchor="middle" fill="#c83a3a">
              7
            </text>
           </g>
          </g>
          <path className="stk-heart" d="M64 18 c-3 -4 -9 -1 -6 4 l6 6 l6 -6 c3 -5 -3 -8 -6 -4 z" fill="#ff4d6a" />
        </>
      );
    case 'zar':
      return (
        <>
          <Face mood="grin" />
          <Mustache />
          <g className="stk-dice">
            <rect x="48" y="56" width="14" height="14" rx="3" fill="#fffaf0" stroke="#bfa77a" strokeWidth="1" transform="rotate(-15 55 63)" />
            <circle cx="52" cy="61" r="1.4" fill="#222" />
            <circle cx="57" cy="65" r="1.4" fill="#222" />
            <rect x="60" y="50" width="14" height="14" rx="3" fill="#fffaf0" stroke="#bfa77a" strokeWidth="1" transform="rotate(20 67 57)" />
            <circle cx="67" cy="57" r="1.4" fill="#222" />
          </g>
          <ellipse className="stk-dice" cx="62" cy="66" rx="10" ry="7" fill={SKIN} stroke={SKIN_D} strokeWidth="1" />
        </>
      );
    case 'dans':
      return (
        <>
          <g className="stk-bounce">
            <Face mood="happy" blush />
            <Mustache />
          </g>
          <g className="stk-confetti">
            <rect x="8" y="10" width="5" height="3" fill="#f6d36b" transform="rotate(20 10 11)" />
            <rect x="66" y="14" width="5" height="3" fill="#5aa2ff" transform="rotate(-30 68 15)" />
            <rect x="12" y="62" width="5" height="3" fill="#3ddc84" transform="rotate(40 14 63)" />
            <rect x="68" y="60" width="5" height="3" fill="#ff7a59" />
          </g>
        </>
      );
    case 'terle':
      return (
        <>
          <Face mood="nervous" />
          <Mustache />
          <path className="stk-drop" d="M58 22 C58 22 52 30 52 33 C52 36.5 54.7 38 58 38 C61.3 38 64 36.5 64 33 C64 30 58 22 58 22 Z" fill="#7fd3f0" stroke="#3a9cc4" strokeWidth="0.8" />
        </>
      );
  }
}

export function Sticker({ id, size = 64 }: { id: string; size?: number }) {
  if (!(STICKERS as readonly string[]).includes(id)) return null;
  return (
    <svg className={`sticker sticker--${id}`} viewBox="0 0 80 84" width={size} height={size * 1.05} aria-hidden="true">
      <Art id={id as StickerId} />
    </svg>
  );
}
