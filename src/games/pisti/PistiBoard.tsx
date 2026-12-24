import type React from 'react';
import { SeatFace } from '../../ui/SeatFace';
import { ShareMoment } from '../../ui/ShareMoment';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Card } from '../cards';
import { PlayingCard } from '../../ui/cards/PlayingCard';
import { Modal } from '../../ui/Modal';
import { preloadClassic } from '../../ui/cards/deck';
import { formatNumber } from '../../ui/format';
import { sideCount, sideOf, wouldCapture, type PistiConfig, type SideHandScore } from './engine';
import './pisti.css';
import { useTurnClock, WinFx } from '../../ui/Celebrate';
import { useSpectating } from '../../online/spectating';
import { AutoPilot, type AutoPilotProps } from '../../ui/AutoPilot';
import { TeaGlass } from '../../ui/TeaGlass';

import { EmojiText } from '../../ui/Emoji';
/** Masanin ekrana cizilen hali (bota karsi ya da cevrimici fark etmez). */
export interface PistiView {
  config: PistiConfig;
  /** Ortadaki kartlar; null = kapali kart. */
  pile: (Card | null)[];
  deckCount: number;
  handCounts: number[];
  capturedCounts: number[];
  pistiPoints: number[];
  totals: number[];
  turn: number;
  phase: 'playing' | 'handOver' | 'gameOver';
  handNo: number;
  moves: number;
  lastEvent: { type: 'play' | 'capture'; seat: number; card: Card; takenVisible?: Card[]; pisti?: number } | null;
  lastHandScores: SideHandScore[] | null;
  winnerSide: number | null;
  myHand: Card[];
}

type Pos = 'bottom' | 'top' | 'left' | 'right';

function posOf(players: number, displaySeat: number): Pos {
  if (players === 2) return displaySeat === 0 ? 'bottom' : 'top';
  return (['bottom', 'right', 'top', 'left'] as Pos[])[displaySeat];
}

function tilt(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return (((h % 15) + 15) % 15) - 7;
}

interface Props {
  view: PistiView;
  mySeat: number;
  names: string[];
  bots: boolean[];
  /** Sira sahibinin hamle suresinin bitis zamani (ms) - cevrimici. */
  deadline?: number | null;
  onPlay: (cardId: string) => void;
  /** El sonu "Sonraki el" (bota karsi). Cevrimicide verilmez (sunucu otomatik ilerletir). */
  onNextHand?: () => void;
  onRestart?: () => void;
  onExit: () => void;
  autopilot?: AutoPilotProps;
  /** Oyun sonu koc notu (bota karsi oyunlarda) */
  endNote?: React.ReactNode;
  leaveText?: string;
  /** Sunucuya gonderilen hamle bekleniyor */
  busy?: boolean;
}

interface Sweep {
  key: number;
  cards: Card[];
  to: Pos;
}

export function PistiBoard({ view, mySeat, names, bots, deadline, onPlay, onNextHand, onRestart, onExit, leaveText, busy, autopilot, endNote }: Props) {
  const watching = useSpectating();
  const { t, i18n } = useTranslation();
  const config = view.config;
  const n = config.players;
  const [selected, setSelected] = useState<string | null>(null);
  const [sweep, setSweep] = useState<Sweep | null>(null);
  const [banner, setBanner] = useState<{ key: number; points: number } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const seenMoves = useRef(view.moves);

  const disp = useCallback((seat: number) => (seat - mySeat + n) % n, [mySeat, n]);
  const pos = useCallback((seat: number) => posOf(n, disp(seat)), [n, disp]);
  const mySide = sideOf(config, mySeat);

  const sideLabel = useCallback(
    (side: number) => {
      if (sideCount(config) === 2 && n === 4) return side === mySide ? t('pisti.yourTeam') : t('pisti.otherTeam');
      return names[side];
    },
    [config, n, mySide, names, t],
  );

  useEffect(() => {
    preloadClassic();
  }, []);

  // Yeni hamle: alma / pisti efektleri
  useEffect(() => {
    if (view.moves === seenMoves.current) return;
    seenMoves.current = view.moves;
    setSelected(null);
    const ev = view.lastEvent;
    if (ev?.type === 'capture') {
      setSweep({ key: view.moves, cards: (ev.takenVisible ?? []).slice(-4), to: pos(ev.seat) });
      if (ev.pisti) setBanner({ key: view.moves, points: ev.pisti });
    }
  }, [view.moves, view.lastEvent, pos]);

  useEffect(() => {
    if (!sweep) return;
    const id = window.setTimeout(() => setSweep((s) => (s?.key === sweep.key ? null : s)), 700);
    return () => window.clearTimeout(id);
  }, [sweep]);
  useEffect(() => {
    if (!banner) return;
    const id = window.setTimeout(() => setBanner((b) => (b?.key === banner.key ? null : b)), 1900);
    return () => window.clearTimeout(id);
  }, [banner]);

  // Geri sayim
  useEffect(() => {
    if (!deadline) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [deadline]);
  const secondsLeft = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
  useTurnClock(deadline);

  const myTurn = !watching && view.phase === 'playing' && view.turn === mySeat && !busy;
  const myHand = view.myHand;
  const top = view.pile.length ? view.pile[view.pile.length - 1] : null;

  const onCardTap = (card: Card) => {
    if (!myTurn) return;
    if (selected === card.id) {
      setSelected(null);
      onPlay(card.id);
    } else setSelected(card.id);
  };

  const ev = view.lastEvent;
  const visiblePile = view.pile.slice(-6);
  const opponents = Array.from({ length: n }, (_, s) => s).filter((s) => s !== mySeat);

  const hint = myTurn
    ? selected
      ? t('pisti.tapAgain')
      : secondsLeft !== null
        ? `${t('pisti.yourTurn')} · ${secondsLeft} ${t('online.sec')}`
        : t('pisti.yourTurn')
    : view.phase === 'playing'
      ? t('pisti.waiting', { name: names[view.turn] }) + (secondsLeft !== null && !bots[view.turn] ? ` · ${secondsLeft}` : '')
      : '';

  return (
    <div className={`pisti pisti--duz pisti--p${n}`}>
      <header className="gbar">
        <button className="iconbtn" onClick={() => setConfirmExit(true)} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="gbar__scores">
          {view.totals.map((total, side) => (
            <div key={side} className={`scorechip ${side === mySide ? 'scorechip--me' : ''}`}>
              <span className="scorechip__name">{sideLabel(side)}</span>
              <span className="scorechip__val">{formatNumber(total, i18n.language)}</span>
            </div>
          ))}
          <div className="gbar__target">
            {config.hands ? t('o101.handOf', { n: Math.max(1, view.handNo), total: config.hands }) : `${t('pisti.target')} ${config.target}`}
          </div>
        </div>
        <button className="iconbtn" onClick={() => setShowHelp(true)} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <section className="ptable-wrap">
        {opponents.map((seat) => (
          <Seat
            key={seat}
            seat={seat}
            pos={pos(seat)}
            name={names[seat]}
            bot={bots[seat]}
            active={view.phase === 'playing' && view.turn === seat}
            cards={view.handCounts[seat]}
            captured={view.capturedCounts[seat]}
            pisti={view.pistiPoints[seat]}
            team={config.teams ? (sideOf(config, seat) === mySide ? 'mate' : 'rival') : undefined}
            t={t}
          />
        ))}

        <div className="ptable">
          <div className="ptable__felt">
            <div className="felt-emblem" aria-hidden="true" />
            <div className="deck" aria-label={t('pisti.deck')}>
              {view.deckCount > 0 && (
                <>
                  <PlayingCard faceDown className="deck__card deck__card--2" />
                  <PlayingCard faceDown className="deck__card deck__card--1" />
                  <PlayingCard faceDown className="deck__card" />
                  <span className="deck__count">{view.deckCount}</span>
                </>
              )}
            </div>

            <div className="pile">
              {visiblePile.map((c, i) => {
                const isTop = i === visiblePile.length - 1;
                const fromCls = isTop && c && ev?.type === 'play' && ev.card.id === c.id ? `from-${pos(ev.seat)}` : '';
                const key = c ? c.id : `h${view.handNo}-${i}`;
                return (
                  <div key={key} className={`pile__card ${fromCls}`} style={{ ['--r' as string]: `${tilt(key)}deg`, zIndex: i }}>
                    <PlayingCard card={c} faceDown={!c} />
                  </div>
                );
              })}
              {sweep && (
                <div key={sweep.key} className={`sweep sweep--${sweep.to}`}>
                  {sweep.cards.map((c, i) => (
                    <div key={c.id} className="pile__card" style={{ ['--r' as string]: `${tilt(c.id)}deg`, zIndex: i }}>
                      <PlayingCard card={c} />
                    </div>
                  ))}
                </div>
              )}
              {view.pile.length > 1 && (
                <span className="pile__count" aria-label={`${t('pisti.score.cards')}: ${view.pile.length}`}>
                  {view.pile.length}
                </span>
              )}
              {view.pile.length === 0 && !sweep && <div className="pile__empty">{t('pisti.emptyPile')}</div>}
            </div>

            {banner && (
              <div key={banner.key} className={`banner ${banner.points === 20 ? 'banner--gold' : ''}`}>
                <i className="banner__rays" aria-hidden="true" />
                <strong>{t('pisti.pisti')}</strong>
                <span>+{banner.points}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className={`me ${myTurn ? 'me--turn' : ''}`}>
        <div className="me__info">
          <div className={`plate ${myTurn ? 'plate--active' : ''}`}>
            <span data-seat={mySeat} className={`avatar ${myTurn ? 'avatar--turn' : ''}`}><SeatFace name={names[mySeat]} me /></span>
            <span className="plate__meta">
              <span className="plate__name">{names[mySeat]}</span>
              {view.pistiPoints[mySeat] > 0 && (
                <span className="plate__stat">
                  {t('pisti.pisti')} +{view.pistiPoints[mySeat]}
                </span>
              )}
            </span>
          </div>
          <Won count={view.capturedCounts[mySeat]} label={t('pisti.taken')} />
          {autopilot && <AutoPilot {...autopilot} />}
          <TeaGlass />
          <span className={`me__hint ${myTurn ? 'me__hint--on' : ''}`}>{hint}</span>
        </div>
        <div className="hand" style={{ ['--n' as string]: myHand.length }}>
          {myHand.map((c, i) => {
            const mid = (myHand.length - 1) / 2;
            const capture = myTurn && !!top && wouldCapture([top], c);
            return (
              <button
                key={c.id}
                className={`hand__card ${selected === c.id ? 'is-selected' : ''} ${capture ? 'is-capture' : ''} ${!myTurn ? 'is-idle' : ''}`}
                style={{ ['--i' as string]: i, ['--rot' as string]: `${(i - mid) * 5}deg`, ['--lift' as string]: `${Math.abs(i - mid) * 5}px` }}
                onClick={() => onCardTap(c)}
                aria-pressed={selected === c.id}
              >
                <PlayingCard card={c} />
              </button>
            );
          })}
        </div>
      </section>

      {view.phase === 'gameOver' && view.winnerSide !== null && <WinFx win={view.winnerSide === mySide} />}
      {view.phase !== 'playing' && view.lastHandScores && (
        <Modal
          title={
            view.phase !== 'gameOver' ? (
              t('pisti.handOver', { n: view.handNo })
            ) : view.winnerSide === null ? (
              t('pisti.gameOver')
            ) : (
              <span className={`result--${view.winnerSide === mySide ? 'win' : 'lose'}`}>
                {view.winnerSide === mySide && !watching ? <EmojiText text={t('pisti.youWon')} /> : t('pisti.winnerIs', { name: sideLabel(view.winnerSide) })}
              </span>
            )
          }
        >
          <table className="scoretable">
            <thead>
              <tr>
                <th />
                {view.lastHandScores.map((_, side) => (
                  <th key={side}>{sideLabel(side)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['cards', 'cards'],
                  ['aces', 'aces'],
                  ['jacks', 'jacks'],
                  ['tenOfDiamonds', 'tenOfDiamonds'],
                  ['twoOfClubs', 'twoOfClubs'],
                  ['majority', 'majority'],
                  ['pisti', 'pistiPoints'],
                ] as const
              ).map(([key, label]) => (
                <tr key={key}>
                  <td>{t(`pisti.score.${label}`)}</td>
                  {view.lastHandScores!.map((s, side) => (
                    <td key={side}>{s[key]}</td>
                  ))}
                </tr>
              ))}
              <tr className="scoretable__sum">
                <td>{t('pisti.score.hand')}</td>
                {view.lastHandScores.map((s, side) => (
                  <td key={side}>{s.total}</td>
                ))}
              </tr>
              <tr className="scoretable__total">
                <td>{t('pisti.score.total')}</td>
                {view.totals.map((v, side) => (
                  <td key={side}>{v}</td>
                ))}
              </tr>
            </tbody>
          </table>
          {view.phase === 'gameOver' && endNote}
          <div className="modal__actions">
            {view.phase === 'gameOver' ? (
              <>
                <button className="btn btn--ghost" onClick={onExit}>
                  {onRestart ? t('common.backToMenu') : t('online.backToLobby')}
                </button>
                {view.winnerSide === mySide && (
                  <ShareMoment info={{ game: 'pisti', won: true, headline: t('share.iWon'), detail: view.totals.join(' – ') }} />
                )}
                {onRestart && (
                  <button className="btn" onClick={onRestart}>
                    {t('pisti.playAgain')}
                  </button>
                )}
              </>
            ) : onNextHand ? (
              <button className="btn" onClick={onNextHand}>
                {t('pisti.nextHand')}
              </button>
            ) : (
              <p className="field__hint">{t('online.nextHandSoon', { n: secondsLeft ?? '' })}</p>
            )}
          </div>
        </Modal>
      )}

      {showHelp && (
        <Modal title={t('pisti.rulesTitle')} onClose={() => setShowHelp(false)}>
          <ul className="rules">
            {(t('pisti.rules', { returnObjects: true }) as string[]).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <div className="modal__actions">
            <button className="btn" onClick={() => setShowHelp(false)}>
              {t('common.gotIt')}
            </button>
          </div>
        </Modal>
      )}

      {confirmExit && (
        <Modal title={t('pisti.leaveTitle')} onClose={() => setConfirmExit(false)}>
          {!watching && <p>{leaveText ?? t('pisti.leaveText')}</p>}
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setConfirmExit(false)}>
              {t('common.cancel')}
            </button>
            <button className="btn" onClick={onExit}>
              {t('pisti.leave')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

interface SeatProps {
  seat: number;
  pos: Pos;
  name: string;
  bot: boolean;
  active: boolean;
  cards: number;
  captured: number;
  pisti: number;
  team?: 'mate' | 'rival';
  t: (k: string) => string;
}

function Seat({ seat, pos, name, bot, active, cards, captured, pisti, team, t }: SeatProps) {
  return (
    <div className={`seat seat--${pos} ${active ? 'seat--active' : ''}`}>
      <div className={`plate ${active ? 'plate--active' : ''} ${team ? `plate--${team}` : ''}`}>
        <span data-seat={seat} className={`avatar ${active ? 'avatar--turn' : ''}`}><SeatFace name={name} /></span>
        <span className="plate__meta">
          <span className="plate__name">
            {name}
            {bot && <em className="botbadge">{t('common.bot')}</em>}
          </span>
          {pisti > 0 && (
            <span className="plate__stat">
              {t('pisti.pisti')} +{pisti}
            </span>
          )}
        </span>
      </div>
      <div className="seat__row">
        <div className="seat__hand">
          {Array.from({ length: cards }, (_, i) => (
            <PlayingCard key={i} faceDown className="seat__card" />
          ))}
        </div>
        <Won count={captured} label={t('pisti.taken')} />
      </div>
    </div>
  );
}

function Won({ count, label }: { count: number; label: string }) {
  return (
    <div className={`won ${count === 0 ? 'won--empty' : ''}`} title={label} aria-label={`${label}: ${count}`}>
      {count > 0 && (
        <>
          <PlayingCard faceDown className="won__card won__card--b" />
          <PlayingCard faceDown className="won__card" />
        </>
      )}
      <span className="won__count">{count}</span>
    </div>
  );
}

