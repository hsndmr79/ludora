// Unvan rozetleri: evrensel semboller (yildiz, metal, degerli tas). Her seviye bir oncekinden daha gorkemli.
// Ortada oyunun kucuk simgesi (kart, zar, tas). Hafif SVG/CSS animasyon.
import { memo, useId } from 'react';
import { titleFor, type TitleDef } from '../server/progress';

type Game = 'pisti' | 'tavla' | 'okey' | 'okey101' | 'batak' | 'poker' | 'bilardo' | 'satranc' | 'rulet' | 'all';

const PAL: Record<TitleDef['id'], { a: string; b: string; c: string; rim: string; star: string }> = {
  caylak: { a: '#c9ced3', b: '#8e979f', c: '#5f676e', rim: '#e9edf0', star: '#ffffff' },
  cirak: { a: '#7fe0a8', b: '#2fa56b', c: '#196b44', rim: '#c9f5dc', star: '#fffbe6' },
  acemi: { a: '#f2b27a', b: '#c0773c', c: '#7d4620', rim: '#ffd9b5', star: '#fff2df' },
  kalfa: { a: '#f4f7fa', b: '#b3bdc7', c: '#6c7884', rim: '#ffffff', star: '#ffffff' },
  usta: { a: '#ffe58a', b: '#e2a92b', c: '#9c6a10', rim: '#fff5c9', star: '#fffdf2' },
  buyukusta: { a: '#ffe58a', b: '#e2a92b', c: '#9c6a10', rim: '#fff5c9', star: '#fffdf2' },
  ustat: { a: '#d9f6ff', b: '#7fd3f0', c: '#2c86b5', rim: '#ffffff', star: '#ffffff' },
  efsane: { a: '#ffd36e', b: '#e0466a', c: '#0f5f66', rim: '#ffe9a8', star: '#fff8dc' },
};

function GameIcon({ game, color }: { game: Game; color: string }) {
  if (game === 'tavla')
    return (
      <g>
        <rect x="-7" y="-7" width="14" height="14" rx="3.2" fill="#fffdf6" stroke={color} strokeWidth="1.2" />
        {[
          [-3.5, -3.5],
          [3.5, 3.5],
          [0, 0],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="1.5" fill={color} />
        ))}
      </g>
    );
  if (game === 'okey' || game === 'okey101')
    return (
      <g>
        <rect x="-6" y="-8.5" width="12" height="17" rx="2.4" fill="#fffdf6" stroke={color} strokeWidth="1.2" />
        <text x="0" y="3.2" textAnchor="middle" fontSize="9" fontWeight="800" fill="#c83a3a" fontFamily="system-ui">
          {game === 'okey101' ? '1' : '7'}
        </text>
        <circle cx="0" cy="5.6" r="1" fill="#c83a3a" />
      </g>
    );
  if (game === 'satranc')
    return (
      <g>
        <circle cx="0" cy="-4.6" r="2.6" fill="#fffdf6" stroke={color} strokeWidth="1.1" />
        <path d="M-2.4 -2 L2.4 -2 L3.4 4 L5 4.2 L5 7 L-5 7 L-5 4.2 L-3.4 4 Z" fill="#fffdf6" stroke={color} strokeWidth="1.1" strokeLinejoin="round" />
      </g>
    );
  if (game === 'rulet')
    return (
      <g>
        <circle r="7.2" fill="#fffdf6" stroke={color} strokeWidth="1.2" />
        <circle r="4.6" fill="none" stroke="#c83a3a" strokeWidth="2.2" strokeDasharray="2.4 2.4" />
        <circle r="1.6" fill={color} />
      </g>
    );
  if (game === 'all')
    return <path d="M0 -7 L2 -2 L7 -2 L3 1.5 L4.5 7 L0 3.8 L-4.5 7 L-3 1.5 L-7 -2 L-2 -2 Z" fill="#fffdf6" stroke={color} strokeWidth="1" />;
  return (
    <g>
      <rect x="-6" y="-8.5" width="12" height="17" rx="2.2" fill="#fffdf6" stroke={color} strokeWidth="1.2" />
      <path d="M0 -3.5 C2.5 -1 3.5 0.5 0 4 C-3.5 0.5 -2.5 -1 0 -3.5 Z" fill="#c83a3a" />
    </g>
  );
}

function Stars({ n, y, color }: { n: number; y: number; color: string }) {
  const gap = 8.5;
  const x0 = -((n - 1) * gap) / 2;
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <path key={i} className="tb-star" style={{ animationDelay: `${i * 0.35}s` }} transform={`translate(${x0 + i * gap} ${y}) scale(0.42)`} d="M0 -9 L2.6 -2.8 L9 -2.8 L3.9 1.2 L5.6 8 L0 4.2 L-5.6 8 L-3.9 1.2 L-9 -2.8 L-2.6 -2.8 Z" fill={color} stroke="rgba(0,0,0,.25)" strokeWidth="1" />
      ))}
    </g>
  );
}

export const TitleIcon = memo(function TitleIcon({ title, game = 'all', size = 48, locked = false }: { title: TitleDef['id']; game?: Game; size?: number; locked?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const p = PAL[title];
  const g = `tb${uid}`;
  const shield = 'M0 -24 C10 -20 18 -19 21 -18 C21 2 16 14 0 24 C-16 14 -21 2 -21 -18 C-18 -19 -10 -20 0 -24 Z';
  const stars = { caylak: 1, cirak: 2, acemi: 3, kalfa: 4, usta: 5, buyukusta: 5, ustat: 5, efsane: 5 }[title];
  const round = title === 'caylak' || title === 'cirak';
  const fancy = title === 'buyukusta' || title === 'ustat' || title === 'efsane';
  return (
    <svg className={`tbadge tbadge--${title} ${locked ? 'is-locked' : ''}`} width={size} height={size} viewBox="-32 -32 64 64" role="img" aria-label={title}>
      <defs>
        <linearGradient id={`${g}m`} x1="0" y1="-1" x2="0" y2="1">
          <stop offset="0" stopColor={p.a} />
          <stop offset=".55" stopColor={p.b} />
          <stop offset="1" stopColor={p.c} />
        </linearGradient>
        <radialGradient id={`${g}s`} cx=".35" cy=".25" r=".7">
          <stop offset="0" stopColor="#fff" stopOpacity=".75" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${g}r`} cx=".4" cy=".35" r=".7">
          <stop offset="0" stopColor="#ff9db0" />
          <stop offset=".5" stopColor="#d11a45" />
          <stop offset="1" stopColor="#6b0820" />
        </radialGradient>
      </defs>
      {title === 'efsane' && <circle className="tb-ring" r="30" fill="none" stroke={p.a} strokeWidth="1.5" strokeDasharray="6 10" opacity=".8" />}
      {(title === 'ustat' || title === 'efsane') && <circle className="tb-halo" r="27" fill={p.a} opacity=".18" />}
      {title === 'buyukusta' && (
        <g fill={`url(#${g}m)`} stroke={p.c} strokeWidth="1">
          <path d="M-19 -8 C-30 -12 -31 2 -27 8 C-24 4 -22 2 -19 2 Z" />
          <path d="M19 -8 C30 -12 31 2 27 8 C24 4 22 2 19 2 Z" />
        </g>
      )}
      <g filter="none">
        {round ? (
          <>
            <circle r="23" fill={p.c} opacity=".5" cy="1.5" />
            <circle r="22" fill={`url(#${g}m)`} stroke={p.rim} strokeWidth="2" />
            <circle r="16.5" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1" />
            <circle r="22" fill={`url(#${g}s)`} />
          </>
        ) : title === 'ustat' || title === 'efsane' ? (
          <>
            <path d="M0 -25 L22 -6 L13 23 L-13 23 L-22 -6 Z" fill={p.c} opacity=".5" transform="translate(0 1.5)" />
            <path d="M0 -25 L22 -6 L13 23 L-13 23 L-22 -6 Z" fill={`url(#${g}m)`} stroke={p.rim} strokeWidth="2" strokeLinejoin="round" />
            <path d="M0 -25 L0 23 M-22 -6 L22 -6 M-13 23 L0 -6 L13 23" stroke="rgba(255,255,255,.35)" strokeWidth=".8" fill="none" />
            <path d="M0 -25 L22 -6 L13 23 L-13 23 L-22 -6 Z" fill={`url(#${g}s)`} />
          </>
        ) : (
          <>
            <path d={shield} fill={p.c} opacity=".5" transform="translate(0 1.5)" />
            <path d={shield} fill={`url(#${g}m)`} stroke={p.rim} strokeWidth="2" strokeLinejoin="round" />
            <path d={shield} transform="scale(.78)" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1.2" />
            <path d={shield} fill={`url(#${g}s)`} />
          </>
        )}
      </g>
      <g transform="translate(0 -1)">
        <GameIcon game={game} color={p.c} />
      </g>
      {title === 'buyukusta' && <circle cx="0" cy="13" r="3.6" fill={`url(#${g}r)`} stroke="#fff3" strokeWidth=".8" />}
      {(title === 'ustat' || title === 'efsane') && (
        <g transform="translate(0 -27)">
          <path d="M-10 4 L-12 -6 L-5 -1 L0 -9 L5 -1 L12 -6 L10 4 Z" fill={title === 'efsane' ? '#ffd36e' : '#ffe58a'} stroke="#9c6a10" strokeWidth="1" strokeLinejoin="round" />
          <circle cx="0" cy="0" r="1.8" fill={`url(#${g}r)`} />
        </g>
      )}
      {!fancy && <Stars n={stars} y={round ? 16 : 16} color={p.star} />}
      {fancy && title !== 'buyukusta' && <Stars n={3} y={17} color={p.star} />}
      {title === 'efsane' && <circle className="tb-sheen" r="22" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2" strokeDasharray="4 60" />}
    </svg>
  );
});

/** Kazanilan oyun sayisina gore oyunun mevcut unvan rozeti. */
export function TitleBadge({ game, wins, size = 32 }: { game: Game; wins: number; size?: number }) {
  return <TitleIcon title={titleFor(wins).id} game={game} size={size} />;
}
