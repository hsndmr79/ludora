// Acilis ekraninda yukleme cizgisinin ucunda kosan cocuk (hareketler running-kid.css icinde).
import './running-kid.css';

function Leg({ side }: { side: 'near' | 'far' }) {
  return (
    <g className={`kid__leg kid__leg--${side}`}>
      <path d="M30 50 V61" stroke="#2f5fa8" strokeWidth="8" />
      <g className="kid__shin">
        <path d="M30 61 V71" stroke="#f0b98d" strokeWidth="5.5" />
        <path d="M29 74 H36" stroke="#fff4e2" strokeWidth="6" />
      </g>
    </g>
  );
}

function Arm({ side }: { side: 'near' | 'far' }) {
  return (
    <g className={`kid__arm kid__arm--${side}`}>
      <path d="M31 36 V43" stroke="#f2795b" strokeWidth="6.5" />
      <path d="M31 44 L39 47" stroke="#f0b98d" strokeWidth="5" />
    </g>
  );
}

export function RunningKid() {
  return (
    <svg className="kid" viewBox="0 0 64 80" width="56" height="70" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g className="kid__body">
        <g className="kid__dim">
          <Arm side="far" />
          <Leg side="far" />
        </g>
        <Leg side="near" />
        {/* govde: one hafif egik */}
        <path d="M32 35 L30 49" stroke="#f2795b" strokeWidth="13" />
        <path d="M27 42 L37 43.5" stroke="#f3c969" strokeWidth="3" strokeLinecap="butt" />
        {/* bas */}
        <circle cx="35" cy="18" r="13" fill="#f7c9a0" />
        <path d="M22 20 C19 6 30 1 38 3 C46 4 49 10 47 13 C41 14 36 12 32 11 C31 15 29 17 28 21 C26 24 23 24 22 20 Z" fill="#5a3218" />
        <circle cx="28.5" cy="20.5" r="2.8" fill="#f0b98d" />
        <ellipse cx="41.5" cy="17.5" rx="1.8" ry="2.4" fill="#2a1a10" />
        <circle cx="42" cy="16.7" r="0.6" fill="#fff" />
        <circle cx="38.5" cy="22.5" r="2.2" fill="#f2795b" opacity="0.45" />
        <path d="M40.5 23.5 Q43 26 45.5 23" stroke="#a5452f" strokeWidth="1.6" />
        <Arm side="near" />
      </g>
    </svg>
  );
}
