import { memo } from 'react';

/** Ozgun, sade SVG avatarlar: 8 erkek (m1-m8) ve 8 kadin (f1-f8). */
interface Spec {
  skin: string;
  hair: string;
  shirt: string;
  bg: string;
  style: 'short' | 'side' | 'curly' | 'bald' | 'beard' | 'cap' | 'spiky' | 'glasses' | 'long' | 'bun' | 'bob' | 'pony' | 'curlyLong' | 'wavy' | 'hijab' | 'braids';
}

const SKINS = ['#F6D2B4', '#EAB993', '#D59A6E', '#A9714B', '#7A4E33'];

export const AVATAR_SPECS: Record<string, Spec> = {
  m1: { skin: SKINS[0], hair: '#3B2518', shirt: '#2E6B8C', bg: '#CFE6F2', style: 'short' },
  m2: { skin: SKINS[1], hair: '#151515', shirt: '#C9473A', bg: '#F6D9CF', style: 'side' },
  m3: { skin: SKINS[3], hair: '#1E1410', shirt: '#2F8C6E', bg: '#D6EFE5', style: 'curly' },
  m4: { skin: SKINS[2], hair: '#5A3A22', shirt: '#E0A33A', bg: '#F7EBCB', style: 'beard' },
  m5: { skin: SKINS[0], hair: '#C98B3C', shirt: '#6D4CA8', bg: '#E5DCF4', style: 'spiky' },
  m6: { skin: SKINS[4], hair: '#0F0B09', shirt: '#1F4560', bg: '#D3E1EA', style: 'cap' },
  m7: { skin: SKINS[1], hair: '#8A8A8A', shirt: '#7A3B2E', bg: '#EEDCD3', style: 'glasses' },
  m8: { skin: SKINS[2], hair: '#2A1A10', shirt: '#3C7D3A', bg: '#DDEEDB', style: 'bald' },
  f1: { skin: SKINS[0], hair: '#6E3B1F', shirt: '#D2486A', bg: '#F8DCE4', style: 'long' },
  f2: { skin: SKINS[1], hair: '#151515', shirt: '#2E6B8C', bg: '#D4E6F1', style: 'bun' },
  f3: { skin: SKINS[3], hair: '#1E1410', shirt: '#E07A2F', bg: '#F9E4D2', style: 'curlyLong' },
  f4: { skin: SKINS[0], hair: '#D9A441', shirt: '#2F8C6E', bg: '#D8EEE4', style: 'bob' },
  f5: { skin: SKINS[2], hair: '#4A2A18', shirt: '#7A4CC0', bg: '#E6DDF6', style: 'pony' },
  f6: { skin: SKINS[1], hair: '#2B1A12', shirt: '#B23A48', bg: '#F3D7DA', style: 'hijab' },
  f7: { skin: SKINS[4], hair: '#0F0B09', shirt: '#E0B23A', bg: '#F6EBC8', style: 'braids' },
  f8: { skin: SKINS[0], hair: '#A33A2A', shirt: '#1F7A8C', bg: '#D3EBEF', style: 'wavy' },
};

function HairBack({ s }: { s: Spec }) {
  switch (s.style) {
    case 'long':
      return <path d="M27 44 C25 26 36 18 50 18 C64 18 75 26 73 44 L76 82 L62 80 L62 50 L38 50 L38 80 L24 82 Z" fill={s.hair} />;
    case 'curlyLong':
      return (
        <g fill={s.hair}>
          {[30, 38, 46, 54, 62, 70].map((x, i) => (
            <circle key={i} cx={x} cy={60 + (i % 2) * 6} r={9} />
          ))}
          <path d="M26 46 C24 24 40 17 50 17 C60 17 76 24 74 46 L74 62 L26 62 Z" />
        </g>
      );
    case 'wavy':
      return <path d="M26 44 C24 24 38 17 50 17 C62 17 76 24 74 44 C78 54 72 62 76 72 L64 76 L62 52 L38 52 L36 76 L24 72 C28 62 22 54 26 44 Z" fill={s.hair} />;
    case 'pony':
      return <path d="M66 30 C82 34 84 56 74 70 C72 58 70 46 64 38 Z" fill={s.hair} />;
    case 'braids':
      return (
        <g fill={s.hair}>
          <path d="M28 44 C26 24 38 18 50 18 C62 18 74 24 72 44 Z" />
          {[0, 1, 2, 3].map((k) => (
            <g key={k}>
              <circle cx={28} cy={50 + k * 8} r={4.5} />
              <circle cx={72} cy={50 + k * 8} r={4.5} />
            </g>
          ))}
        </g>
      );
    case 'hijab':
      return <path d="M22 50 C20 24 36 14 50 14 C64 14 80 24 78 50 L80 84 L20 84 Z" fill={s.shirt} />;
    default:
      return null;
  }
}

function HairFront({ s }: { s: Spec }) {
  switch (s.style) {
    case 'short':
      return <path d="M32 40 C32 24 42 20 50 20 C60 20 69 25 68 40 C62 32 50 30 40 33 C36 34 34 37 32 40 Z" fill={s.hair} />;
    case 'side':
      return <path d="M31 42 C30 24 42 19 52 19 C64 20 70 28 69 42 C64 34 56 29 44 30 C38 31 34 35 31 42 Z" fill={s.hair} />;
    case 'curly':
      return (
        <g fill={s.hair}>
          {[34, 41, 48, 55, 62, 66].map((x, i) => (
            <circle key={i} cx={x} cy={i % 2 ? 26 : 30} r={7} />
          ))}
        </g>
      );
    case 'beard':
      return (
        <g fill={s.hair}>
          <path d="M33 38 C33 24 42 20 50 20 C59 20 67 24 67 38 C60 32 40 32 33 38 Z" />
          <path d="M35 48 C36 62 44 68 50 68 C56 68 64 62 65 48 C60 56 54 57 50 57 C46 57 40 56 35 48 Z" />
        </g>
      );
    case 'spiky':
      return <path d="M32 38 L34 24 L40 30 L44 18 L50 28 L56 17 L60 29 L66 22 L68 38 C60 33 40 33 32 38 Z" fill={s.hair} />;
    case 'cap':
      return (
        <g>
          <path d="M31 38 C31 22 42 18 50 18 C58 18 69 22 69 38 Z" fill={s.shirt} />
          <path d="M50 38 L78 40 C78 44 66 44 50 42 Z" fill={s.shirt} opacity="0.85" />
          <circle cx="50" cy="20" r="2.5" fill="#fff" opacity="0.8" />
        </g>
      );
    case 'glasses':
      return (
        <g>
          <path d="M33 36 C34 24 44 21 50 21 C58 21 66 24 67 36 C60 30 40 30 33 36 Z" fill={s.hair} />
          <g fill="none" stroke="#2B2B2B" strokeWidth="2">
            <circle cx="43" cy="45" r="6" />
            <circle cx="57" cy="45" r="6" />
            <path d="M49 45 H51" />
          </g>
        </g>
      );
    case 'bald':
      return <path d="M34 36 C36 28 44 24 50 24 C56 24 64 28 66 36" fill="none" stroke={s.hair} strokeWidth="2" opacity="0.4" />;
    case 'long':
    case 'wavy':
      return <path d="M32 42 C32 26 42 21 50 21 C58 21 68 26 68 42 C62 33 52 30 46 31 C40 32 35 36 32 42 Z" fill={s.hair} />;
    case 'bun':
      return (
        <g fill={s.hair}>
          <circle cx="50" cy="16" r="9" />
          <path d="M32 40 C32 24 42 20 50 20 C58 20 68 24 68 40 C62 32 38 32 32 40 Z" />
        </g>
      );
    case 'bob':
      return <path d="M28 52 C26 26 40 19 50 19 C60 19 74 26 72 52 L66 52 C66 40 60 32 50 31 C40 32 34 40 34 52 Z" fill={s.hair} />;
    case 'pony':
      return <path d="M32 40 C32 24 42 20 50 20 C58 20 68 24 68 40 C62 32 38 32 32 40 Z" fill={s.hair} />;
    case 'curlyLong':
      return (
        <g fill={s.hair}>
          {[36, 44, 52, 60, 66].map((x, i) => (
            <circle key={i} cx={x} cy={i % 2 ? 26 : 29} r={7} />
          ))}
        </g>
      );
    case 'braids':
      return null;
    case 'hijab':
      return <path d="M30 46 C30 30 40 24 50 24 C60 24 70 30 70 46" fill="none" stroke={s.shirt} strokeWidth="4" />;
  }
}

const PHOTO_AVATARS = true;

interface Props {
  id?: string | null;
  size?: number;
  className?: string;
  title?: string;
}

export const Avatar = memo(function Avatar({ id, size = 40, className, title }: Props) {
  const s = AVATAR_SPECS[id ?? ''] ?? AVATAR_SPECS.m1;
  const female = (id ?? '').startsWith('f');
  // Gemini ile cizilmis portre (16 hazir yuz); asagidaki vektor cizim yedek olarak duruyor
  const key = AVATAR_SPECS[id ?? ''] ? (id as string) : 'm1';
  if (PHOTO_AVATARS) {
    return (
      <svg className={`avatarsvg ${className ?? ''}`} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title ?? 'avatar'}>
        <circle cx="50" cy="50" r="50" fill={s.bg} />
        <image href={`/avatars/${key}.webp`} width="100" height="100" style={{ clipPath: 'circle(50% at 50% 50%)' }} />
      </svg>
    );
  }
  return (
    <svg className={`avatarsvg ${className ?? ''}`} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title ?? 'avatar'}>
      <circle cx="50" cy="50" r="50" fill={s.bg} />
      <HairBack s={s} />
      {/* govde */}
      <path d="M18 100 C18 80 32 70 50 70 C68 70 82 80 82 100 Z" fill={s.shirt} />
      <path d={female ? 'M42 71 Q50 80 58 71' : 'M43 71 L50 78 L57 71'} fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="2" />
      {/* boyun + yuz */}
      <rect x="44" y="58" width="12" height="14" rx="5" fill={s.skin} />
      <rect x="44" y="64" width="12" height="4" fill="#000" opacity="0.08" />
      <ellipse cx="50" cy="44" rx="17" ry="19" fill={s.skin} />
      <ellipse cx="33.5" cy="46" rx="3" ry="4" fill={s.skin} />
      <ellipse cx="66.5" cy="46" rx="3" ry="4" fill={s.skin} />
      {/* yuz ifadesi */}
      <circle cx="43" cy="45" r="2.2" fill="#2B1E18" />
      <circle cx="57" cy="45" r="2.2" fill="#2B1E18" />
      <circle cx="43.7" cy="44.2" r="0.7" fill="#fff" />
      <circle cx="57.7" cy="44.2" r="0.7" fill="#fff" />
      <circle cx="39" cy="52" r="3" fill="#EE8E7A" opacity="0.35" />
      <circle cx="61" cy="52" r="3" fill="#EE8E7A" opacity="0.35" />
      <path d="M44.5 54 Q50 59 55.5 54" fill="none" stroke="#7A3A2A" strokeWidth="2" strokeLinecap="round" />
      {female && <path d="M45.5 55 Q50 58.5 54.5 55" fill="none" stroke="#D2484C" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />}
      <HairFront s={s} />
    </svg>
  );
});
