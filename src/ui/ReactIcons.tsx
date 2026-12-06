// Tepki simgeleri: sistem emojileri yerine elle cizilmis, parlak, golgeli SVG simgeler.
// Hepsi gradyan + parlama + alt temas golgesiyle "3B" gorunur; SVG filtresi yok (telefonda hafif).
// Agda yine emoji karakteri gider (eski surumlerle uyumlu); sadece ekranda bu cizimler gosterilir.
import { useId, type ReactNode } from 'react';

type Draw = (id: (k: string) => string) => ReactNode;

/** Yuvarlak, parlak yuz govdesi */
const sphere = (id: (k: string) => string, c: [string, string, string], body?: ReactNode) => (
  <>
    <defs>
      <radialGradient id={id('b')} cx="38%" cy="32%" r="70%">
        <stop offset="0" stopColor={c[0]} />
        <stop offset=".6" stopColor={c[1]} />
        <stop offset="1" stopColor={c[2]} />
      </radialGradient>
    </defs>
    <circle cx="32" cy="32" r="25" fill={`url(#${id('b')})`} stroke={c[2]} strokeWidth="1.2" />
    {body}
    <ellipse cx="24" cy="18" rx="10" ry="6" fill="#fff" opacity=".55" transform="rotate(-25 24 18)" />
  </>
);
const YELLOW: [string, string, string] = ['#fff3a6', '#ffc93c', '#d8811a'];
const eye = (x: number) => <ellipse cx={x} cy="28" rx="3" ry="4.2" fill="#4a2a08" />;
const happyEye = (x: number) => <path d={`M${x - 5} 29 Q${x} 22 ${x + 5} 29`} fill="none" stroke="#4a2a08" strokeWidth="3" strokeLinecap="round" />;

const DRAW: Record<string, Draw> = {
  '😂': (id) =>
    sphere(id, YELLOW, (
      <>
        {happyEye(24)}
        {happyEye(40)}
        <path d="M19 37 Q32 52 45 37 Z" fill="#7a2418" stroke="#4a1208" strokeWidth="1.2" />
        <path d="M23 38 L41 38 L40 41 L24 41 Z" fill="#fff" />
        <path d="M13 30 C9 36 9 41 12 43 C15 45 18 41 16 36 Z" fill="#5ec8ff" stroke="#2a8ad0" strokeWidth=".8" />
        <path d="M51 30 C55 36 55 41 52 43 C49 45 46 41 48 36 Z" fill="#5ec8ff" stroke="#2a8ad0" strokeWidth=".8" />
      </>
    )),
  '😮': (id) =>
    sphere(id, YELLOW, (
      <>
        {eye(24)}
        {eye(40)}
        <path d="M20 19 Q24 16 28 19 M36 19 Q40 16 44 19" fill="none" stroke="#8a5212" strokeWidth="2" strokeLinecap="round" />
        <ellipse cx="32" cy="42" rx="6" ry="7.5" fill="#5a1a0a" />
        <ellipse cx="32" cy="45" rx="3.5" ry="2.5" fill="#c2403a" />
      </>
    )),
  '😡': (id) =>
    sphere(id, ['#ffb08a', '#f04a2a', '#8a1408'], (
      <>
        <path d="M17 21 L28 26 M47 21 L36 26" stroke="#4a0a04" strokeWidth="3.2" strokeLinecap="round" />
        {eye(24)}
        {eye(40)}
        <path d="M22 45 Q32 37 42 45" fill="none" stroke="#4a0a04" strokeWidth="3.2" strokeLinecap="round" />
      </>
    )),
  '😎': (id) =>
    sphere(id, YELLOW, (
      <>
        <path d="M12 24 L52 24 L50 30 C49 35 42 36 38 32 L34 27 L30 27 L26 32 C22 36 15 35 14 30 Z" fill="#1a1a22" />
        <path d="M17 26 L24 26 L19 31 Z M39 26 L46 26 L41 31 Z" fill="#fff" opacity=".45" />
        <path d="M22 41 Q32 49 42 41" fill="none" stroke="#4a2a08" strokeWidth="3" strokeLinecap="round" />
      </>
    )),
  '🔥': (id) => (
    <>
      <defs>
        <linearGradient id={id('f')} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#c81e0a" />
          <stop offset=".5" stopColor="#ff6a1a" />
          <stop offset="1" stopColor="#ffc93c" />
        </linearGradient>
        <linearGradient id={id('g')} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ffb21a" />
          <stop offset="1" stopColor="#fff7c2" />
        </linearGradient>
      </defs>
      <path d="M32 6 C36 18 50 22 48 40 C47 52 38 58 32 58 C24 58 15 52 15 41 C15 31 22 27 24 18 C28 24 28 28 30 30 C33 24 34 14 32 6 Z" fill={`url(#${id('f')})`} stroke="#9a1406" strokeWidth="1" />
      <path d="M32 30 C34 38 42 40 40 49 C39 54 35 56 32 56 C27 56 23 52 24 46 C25 41 29 40 30 35 C31 38 31 40 32 41 C33 37 33 34 32 30 Z" fill={`url(#${id('g')})`} />
      <ellipse cx="26" cy="30" rx="3" ry="7" fill="#fff" opacity=".35" transform="rotate(20 26 30)" />
    </>
  ),
  '👍': (id) => (
    <>
      <defs>
        <linearGradient id={id('s')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe0b8" />
          <stop offset=".6" stopColor="#f4b46e" />
          <stop offset="1" stopColor="#c87a36" />
        </linearGradient>
      </defs>
      <rect x="10" y="30" width="10" height="24" rx="3" fill="#3a6fd8" stroke="#1e3f8a" strokeWidth="1" />
      <path d="M20 31 L28 30 C31 24 30 16 33 10 C37 8 40 12 39 18 L37 27 L50 27 C55 27 56 32 53 35 C56 37 55 41 52 42 C54 44 53 48 50 49 C52 51 50 55 46 55 L26 55 C22 55 20 53 20 51 Z" fill={`url(#${id('s')})`} stroke="#9a5a22" strokeWidth="1.2" />
      <path d="M38 35 L51 35 M38 42 L50 42 M38 49 L47 49" stroke="#b06a2a" strokeWidth="1.2" opacity=".6" />
      <ellipse cx="33" cy="16" rx="2.5" ry="5" fill="#fff" opacity=".5" transform="rotate(15 33 16)" />
    </>
  ),
  '👏': (id) => (
    <>
      <defs>
        <linearGradient id={id('s')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe0b8" />
          <stop offset=".6" stopColor="#f4b46e" />
          <stop offset="1" stopColor="#c87a36" />
        </linearGradient>
      </defs>
      <g className="ricon__clap">
        <path d="M14 46 C10 38 12 26 18 18 L24 11 C26 9 29 11 27 14 L23 21 L31 10 C33 8 36 10 34 13 L28 22 L36 13 C38 11 41 13 39 16 L32 25 L38 20 C40 18 43 20 41 23 L32 36 C28 44 22 50 14 46 Z" fill={`url(#${id('s')})`} stroke="#9a5a22" strokeWidth="1.2" />
      </g>
      <path d="M26 50 C22 44 24 32 30 24 L36 17 C38 15 41 17 39 20 L35 27 L43 16 C45 14 48 16 46 19 L40 28 L48 19 C50 17 53 19 51 22 L44 31 L50 26 C52 24 55 26 53 29 L44 42 C40 50 34 54 26 50 Z" fill={`url(#${id('s')})`} stroke="#9a5a22" strokeWidth="1.2" />
      <path d="M8 14 L12 18 M6 24 L11 25 M14 6 L16 11" stroke="#ffc93c" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  '🙏': (id) => (
    <>
      <defs>
        <linearGradient id={id('s')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe0b8" />
          <stop offset=".6" stopColor="#f4b46e" />
          <stop offset="1" stopColor="#c87a36" />
        </linearGradient>
      </defs>
      <path d="M31 8 C27 8 25 14 24 22 L20 40 L12 50 L22 58 L31 46 Z" fill={`url(#${id('s')})`} stroke="#9a5a22" strokeWidth="1.2" />
      <path d="M33 8 C37 8 39 14 40 22 L44 40 L52 50 L42 58 L33 46 Z" fill={`url(#${id('s')})`} stroke="#9a5a22" strokeWidth="1.2" />
      <path d="M32 6 L32 46" stroke="#9a5a22" strokeWidth="1.2" />
      <path d="M22 4 L20 0 M42 4 L44 0 M32 2 L32 -2" stroke="#ffc93c" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="28" cy="20" rx="1.8" ry="6" fill="#fff" opacity=".5" />
    </>
  ),
  '☕': (id) => (
    <>
      <defs>
        <linearGradient id={id('t')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e0601c" />
          <stop offset="1" stopColor="#8a1e08" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="56" rx="20" ry="5" fill="#d8443a" stroke="#8a1e18" strokeWidth="1" />
      <path d="M20 18 C20 28 25 31 25 37 C25 43 20 46 22 53 L42 53 C44 46 39 43 39 37 C39 31 44 28 44 18 Z" fill={`url(#${id('t')})`} stroke="#fff" strokeWidth="1.6" strokeOpacity=".8" />
      <path d="M23 20 C23 27 26 30 27 35" fill="none" stroke="#fff" strokeWidth="2" opacity=".55" strokeLinecap="round" />
      <path className="ricon__steam" d="M28 14 q3 -4 0 -8 M36 14 q3 -4 0 -8" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".8" />
    </>
  ),
  '🍅': (id) =>
    sphere(id, ['#ff9a7a', '#e8301c', '#8a1004'], (
      <path d="M32 9 L35 15 L42 12 L37 18 L44 21 L36 21 L32 26 L28 21 L20 21 L27 18 L22 12 L29 15 Z" fill="#3aa84a" stroke="#1d6a28" strokeWidth="1" />
    )),
  '🥚': (id) => (
    <>
      <defs>
        <radialGradient id={id('e')} cx="38%" cy="30%" r="75%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".7" stopColor="#f3ead8" />
          <stop offset="1" stopColor="#c9b48a" />
        </radialGradient>
      </defs>
      <path d="M32 6 C44 6 52 26 52 38 C52 51 43 58 32 58 C21 58 12 51 12 38 C12 26 20 6 32 6 Z" fill={`url(#${id('e')})`} stroke="#b09a70" strokeWidth="1.2" />
      <ellipse cx="25" cy="20" rx="5" ry="8" fill="#fff" opacity=".8" transform="rotate(20 25 20)" />
    </>
  ),
  '🌹': (id) => (
    <>
      <defs>
        <radialGradient id={id('r')} cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#ff8a9a" />
          <stop offset=".6" stopColor="#e01838" />
          <stop offset="1" stopColor="#7a0418" />
        </radialGradient>
      </defs>
      <path d="M32 34 L31 60" stroke="#2a8a3a" strokeWidth="3" strokeLinecap="round" />
      <path d="M31 48 C24 42 16 46 14 50 C21 52 27 51 31 48 Z" fill="#3aa84a" stroke="#1d6a28" strokeWidth="1" />
      <circle cx="32" cy="22" r="16" fill={`url(#${id('r')})`} stroke="#6a0414" strokeWidth="1" />
      <path d="M32 12 C24 12 21 22 27 27 C33 31 40 26 38 20 C36 15 30 16 30 21 C30 24 34 24 34 21" fill="none" stroke="#7a0418" strokeWidth="1.8" strokeLinecap="round" />
      <ellipse cx="25" cy="14" rx="5" ry="3" fill="#fff" opacity=".45" transform="rotate(-30 25 14)" />
    </>
  ),
  '💋': (id) => (
    <>
      <defs>
        <linearGradient id={id('l')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff6a8a" />
          <stop offset=".55" stopColor="#e0143c" />
          <stop offset="1" stopColor="#8a0420" />
        </linearGradient>
      </defs>
      <path d="M6 30 C14 18 24 16 32 23 C40 16 50 18 58 30 C50 44 40 50 32 50 C24 50 14 44 6 30 Z" fill={`url(#${id('l')})`} stroke="#6a0418" strokeWidth="1.2" />
      <path d="M8 30 C18 33 26 34 32 32 C38 34 46 33 56 30" fill="none" stroke="#5a0214" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="22" cy="24" rx="6" ry="2.5" fill="#fff" opacity=".55" transform="rotate(-12 22 24)" />
      <ellipse cx="36" cy="41" rx="7" ry="2.4" fill="#fff" opacity=".35" />
    </>
  ),
  '⚡': (id) => (
    <>
      <defs>
        <linearGradient id={id('z')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff7b0" />
          <stop offset=".5" stopColor="#ffd21a" />
          <stop offset="1" stopColor="#e08a00" />
        </linearGradient>
      </defs>
      <path d="M38 4 L14 36 L29 36 L24 60 L50 26 L35 26 Z" fill={`url(#${id('z')})`} stroke="#9a5a00" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M35 10 L21 31" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".7" />
    </>
  ),
};

/** Gemini ile cizilmis atilan hediyeler (varsa SVG cizim yerine bunlar gosterilir). */
const PHOTO: Record<string, string> = {
  '🌹': '/icons/throw-rose.webp',
  '🍅': '/icons/throw-tomato.webp',
  '🥚': '/icons/throw-egg.webp',
  '💋': '/icons/throw-kiss.webp',
  '☕': '/icons/throw-tea.webp',
  '😂': '/react/laugh.webp',
  '😮': '/react/wow.webp',
  '😡': '/react/angry.webp',
  '😎': '/react/cool.webp',
  '🔥': '/react/fire.webp',
  '👍': '/react/like.webp',
  '🙏': '/react/pray.webp',
  '⚡': '/react/bolt.webp',
  '👏': '/react/clap.webp',
};

export const hasReactIcon = (e: string) => e in DRAW;

/** Parlak tepki simgesi. Cizimi olmayan karakterler icin sistem emojisine duser. */
export function ReactIcon({ e, size = 36, className = '' }: { e: string; size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const draw = DRAW[e];
  if (PHOTO[e]) return <img className={`ricon ${className}`} src={PHOTO[e]} width={size} height={size} alt="" aria-hidden="true" draggable={false} />;
  if (!draw) return <span style={{ fontSize: size * 0.85, lineHeight: 1 }}>{e}</span>;
  return (
    <svg className={`ricon ${className}`} viewBox="-2 -4 68 72" width={size} height={size} aria-hidden="true">
      <ellipse cx="32" cy="64" rx="18" ry="3.2" fill="#000" opacity=".28" />
      {draw((k) => `${uid}${k}`)}
    </svg>
  );
}
