// Gunun kahve fali: ana ekranda bir fincan. Dokununca fincan kapanir, sogur, acilir ve gunun
// (eglencelik) fali cikar: fincanda gorulen sekil, anlami, sansli oyun ve sansli sayi.
// Gunde bir fal; ayni gun ayni oyuncu hep ayni fali gorur (tarih + oyuncu kimliginden uretilir).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProfile } from '../net/profile';
import { play } from '../ui/sfx';
import type { Nav } from '../App';
import { GIcon } from '../ui/GIcon';

import { Emo } from '../ui/Emoji';
const SYMBOLS = ['bird', 'road', 'fish', 'ring', 'mountain', 'heart', 'key', 'star', 'tree', 'horse', 'moon', 'eye'] as const;
const SYMBOL_ICON: Record<string, string> = { bird: '🕊️', road: '🛤️', fish: '🐟', ring: '💍', mountain: '⛰️', heart: '❤️', key: '🗝️', star: '⭐', tree: '🌳', horse: '🐎', moon: '🌙', eye: '🧿' };
const GAMES = ['okey', 'okey101', 'tavla', 'pisti', 'batak', 'poker'] as const;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const today = () => new Date().toISOString().slice(0, 10);

export function fortuneFor(uid: string, day: string) {
  const h = hash(`${uid}:${day}`);
  return {
    symbol: SYMBOLS[h % SYMBOLS.length],
    game: GAMES[(h >>> 8) % GAMES.length],
    number: 1 + ((h >>> 12) % 13),
  };
}

export function CoffeeFortune({ nav }: { nav: Nav }) {
  const { t } = useTranslation();
  const prof = useProfile();
  const uid = prof?.profile?.id ?? 'guest';
  const day = today();
  const [stage, setStage] = useState<'cup' | 'brew' | 'open'>(() => (localStorage.getItem('ludora.fortune') === day ? 'open' : 'cup'));
  const [show, setShow] = useState(false);
  const f = fortuneFor(uid, day);

  useEffect(() => {
    if (stage !== 'brew') return;
    const id = window.setTimeout(() => {
      setStage('open');
      setShow(true);
      play('gift');
      localStorage.setItem('ludora.fortune', day);
    }, 2200);
    return () => window.clearTimeout(id);
  }, [stage, day]);

  const tap = () => {
    if (stage === 'cup') {
      play('chip');
      setStage('brew');
    } else if (stage === 'open') setShow((s) => !s);
  };

  return (
    <div className={`fortune fortune--${stage}`}>
      <button className="fortune__head" onClick={tap} disabled={stage === 'brew'}>
        <span className="fortune__cup" aria-hidden="true">
          {/* Gemini fincanlari: kapali (ters cevrilmis) ve acik (telveli) */}
          <img className="fortune__cupbody fortune__cupimg" src={stage === 'open' ? '/icons/fortune-open.webp' : '/icons/fortune-cup.webp'} width="52" height="52" alt="" />
          {stage === 'brew' && (
            <span className="fortune__steam">
              <i />
              <i />
              <i />
            </span>
          )}
        </span>
        <span className="fortune__text">
          <strong><GIcon name="coffee" /> {t('fortune.title')}</strong>
          <small>{stage === 'cup' ? t('fortune.tap') : stage === 'brew' ? t('fortune.brewing') : t('fortune.seen', { s: t(`fortune.sym.${f.symbol}`) })}</small>
        </span>
        {stage === 'open' && <span className="fortune__sym">{SYMBOL_ICON[f.symbol] ? <img className="fortune__symimg" src={`/fortune/${f.symbol}.webp`} alt="" /> : null}</span>}
      </button>
      {stage === 'open' && show && (
        <div className="fortune__body">
          <p>
            <b>{t('fortune.inCup', { s: t(`fortune.sym.${f.symbol}`) })}</b> {t(`fortune.mean.${f.symbol}`)}
          </p>
          <div className="fortune__lucky">
            <button className="btn btn--sm" onClick={() => nav({ name: 'online', game: f.game } as any)}>
              <Emo e="🍀" /> {t('fortune.luckyGame', { g: t(`games.${f.game}.name`) })}
            </button>
            <span>
              <Emo e="🔢" /> {t('fortune.luckyNo')} <b>{f.number}</b>
            </span>
          </div>
          <small className="fortune__note">{t('fortune.note')}</small>
        </div>
      )}
    </div>
  );
}
