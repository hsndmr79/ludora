// Masadaki ince belli cay bardagi: buhari tuter; dokununca bir yudum alinir, bitince yeniden doldurulur.
// Hafif: tek SVG + CSS (filtre yok).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { play } from './sfx';

export function TeaGlass() {
  const { t } = useTranslation();
  const [level, setLevel] = useState(1); // 1 dolu .. 0 bos
  const [sip, setSip] = useState(0);
  const tap = () => {
    setSip((k) => k + 1);
    if (level <= 0.3) {
      setLevel(1);
      play('chip');
    } else setLevel((l) => Math.max(0, l - 0.35));
  };
  // Bardak ici: y=8 (agiz) .. y=40 (dip). Cay seviyesi
  const top = 40 - 30 * level;
  return (
    <button className={`tea ${sip ? 'is-sip' : ''}`} key={sip} onClick={tap} aria-label={level <= 0.3 ? t('tea.refill') : t('tea.sip')}>
      {level > 0.3 && (
        <span className="tea__steam" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
      <svg viewBox="0 0 40 52" width="26" height="34" aria-hidden="true">
        <defs>
          <linearGradient id="tea-liq" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#7a1f0c" />
            <stop offset="0.45" stopColor="#c2401c" />
            <stop offset="1" stopColor="#6a1a08" />
          </linearGradient>
          <clipPath id="tea-in">
            <path d="M9 8 C9 18 13 22 13 26 C13 30 9 34 10 40 L30 40 C31 34 27 30 27 26 C27 22 31 18 31 8 Z" />
          </clipPath>
        </defs>
        {/* tabak */}
        <ellipse cx="20" cy="46" rx="18" ry="4.5" fill="#d8443a" />
        <ellipse cx="20" cy="45" rx="15" ry="3.2" fill="#f0f0f0" opacity="0.9" />
        {/* cay */}
        <rect x="0" y={top} width="40" height={44 - top} fill="url(#tea-liq)" clipPath="url(#tea-in)" />
        {/* cam */}
        <path d="M9 8 C9 18 13 22 13 26 C13 30 9 34 10 40 L30 40 C31 34 27 30 27 26 C27 22 31 18 31 8 Z" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.85)" strokeWidth="1.2" />
        <path d="M12 11 C12 17 15 21 15 25" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="1.3" strokeLinecap="round" />
        <ellipse cx="20" cy="8" rx="11" ry="2" fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="1" />
        {/* kasik */}
        <path d="M28 6 L36 40" stroke="#cfd4da" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </button>
  );
}
