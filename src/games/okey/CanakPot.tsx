// Canak Okey: masanin ortasindaki parlak altin canak. Icindeki jeton yigini miktarla buyur, yaninda
// carpan rozeti (x1..x5) durur. Cip eklenince canak hafifce zipler; canak kirilinca catlar, parlar ve
// jetonlar kazananin koltuguna ([data-seat] avatar) ucar. Sadece transform/opacity animasyonu (mobil GPU).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../../ui/format';
import { play } from '../../ui/sfx';

interface Props {
  pot: number;
  mult: number;
  /** El sonu: canagi kiran koltuk ve aldigi toplam (yoksa null). */
  broke: { seat: number; amount: number; key: string } | null;
}

/** Yigindaki jeton sayisi: miktarla logaritmik buyur (3..12). */
const stackOf = (pot: number) => (pot <= 0 ? 0 : Math.min(12, 3 + Math.floor(Math.log2(1 + pot / 200) * 2)));

interface Fly {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  delay: number;
}

export function CanakPot({ pot, mult, broke }: Props) {
  const { t, i18n } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const prevPot = useRef(pot);
  const [bump, setBump] = useState(0);
  const [cracked, setCracked] = useState<string | null>(null);
  const [fly, setFly] = useState<Fly[]>([]);
  const [gain, setGain] = useState<{ x: number; y: number; n: number; k: string } | null>(null);

  // Cip eklendi: zipla
  useEffect(() => {
    if (pot > prevPot.current) setBump((b) => b + 1);
    prevPot.current = pot;
  }, [pot]);

  // Canak kirildi: catlama + jetonlar kazanana ucar
  useLayoutEffect(() => {
    if (!broke || cracked === broke.key) return;
    setCracked(broke.key);
    const box = ref.current?.getBoundingClientRect();
    const target = document.querySelector(`[data-seat="${broke.seat}"]`)?.getBoundingClientRect();
    if (!box) return;
    const x = box.left + box.width / 2;
    const y = box.top + box.height * 0.35;
    const tx = target ? target.left + target.width / 2 : x;
    const ty = target ? target.top + target.height / 2 : y - 120;
    setFly(
      Array.from({ length: 14 }, (_, i) => ({
        id: i,
        x: x + (i % 2 ? 1 : -1) * ((i * 7) % 22),
        y: y + ((i * 5) % 12),
        dx: tx - x,
        dy: ty - y,
        delay: 260 + i * 45,
      })),
    );
    setGain({ x: tx, y: ty, n: broke.amount, k: broke.key });
    play('gift');
    const id = window.setTimeout(() => setFly([]), 1700);
    const id2 = window.setTimeout(() => setGain(null), 2600);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(id2);
    };
  }, [broke?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = stackOf(pot);
  const isCracked = !!broke && cracked === broke.key;
  return (
    <>
      <div ref={ref} className={`canak ${isCracked ? 'is-broken' : ''} ${mult > 1 ? 'is-hot' : ''}`} aria-label={`${t('okey.pot')}: ${pot} ×${mult}`}>
        <span key={bump} className="canak__bowl" aria-hidden="true">
          <span className="canak__stack">
            {Array.from({ length: n }, (_, i) => (
              <i key={i} className={`canak__chip canak__chip--${i % 3}`} style={{ ['--i' as string]: i, marginLeft: ((i * 7) % 11) - 5 }} />
            ))}
          </span>
          <span className="canak__rim" />
          <span className="canak__body" />
          {isCracked && <span className="canak__crack" />}
          {isCracked && <span className="canak__flash" />}
        </span>
        <span className="canak__mult" key={`m${mult}`}>
          ×{mult}
        </span>
        <span className="canak__val">
          <i className="chipicon" aria-hidden="true" /> {formatNumber(pot, i18n.language)}
        </span>
        <span className="canak__label">{t('okey.pot')}</span>
      </div>
      {fly.map((f) => (
        <i
          key={f.id}
          className="canakfly"
          style={{ left: f.x, top: f.y, animationDelay: `${f.delay}ms`, ['--dx' as string]: `${f.dx}px`, ['--dy' as string]: `${f.dy}px` }}
          aria-hidden="true"
        />
      ))}
      {gain && (
        <span key={gain.k} className="canakgain" style={{ left: gain.x, top: gain.y }}>
          +{formatNumber(gain.n, i18n.language)}
        </span>
      )}
    </>
  );
}
