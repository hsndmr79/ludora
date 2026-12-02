import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng, type Card } from '../cards';
import { PlayingCard } from '../../ui/cards/PlayingCard';
import { Modal } from '../../ui/Modal';
import { preloadClassic } from '../../ui/cards/deck';
import { formatNumber } from '../../ui/format';
import { newGame, nextHand, playCard, sideCount, sideOf, wouldCapture, type PistiConfig, type PistiState } from './engine';
import { chooseCard } from './bot';
import './pisti.css';

type Pos = 'bottom' | 'top' | 'left' | 'right';
const MY_SEAT = 0;
const BOT_NAMES = ['Mira', 'Kaan', 'Leo'];

function seatPos(players: number, seat: number): Pos {
  if (players === 2) return seat === 0 ? 'bottom' : 'top';
  return (['bottom', 'right', 'top', 'left'] as Pos[])[seat];
}

/** Kart kimliginden sabit kucuk egim (yigin dogal gorunsun). */
function tilt(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return ((h % 15) + 15) % 15 - 7;
}

interface Sweep {
  key: number;
  cards: Card[];
  to: Pos;
}

interface Props {
  config: PistiConfig;
  onExit: () => void;
}

export default function PistiGame({ config, onExit }: Props) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<PistiState>(() => newGame(config, cryptoRng, config.players - 1));
  const [selected, setSelected] = useState<string | null>(null);
  const [sweep, setSweep] = useState<Sweep | null>(null);
  const [banner, setBanner] = useState<{ key: number; points: number } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const eventKey = useRef(0);

  const n = config.players;
  const names = useMemo(() => [t('pisti.you'), ...BOT_NAMES.slice(0, n - 1)], [t, n]);
  const isBot = (seat: number) => seat !== MY_SEAT;

  const sideLabel = useCallback(
    (side: number) => {
      if (sideCount(config) === 2 && config.players === 4) return side === sideOf(config, MY_SEAT) ? t('pisti.yourTeam') : t('pisti.otherTeam');
      return names[side];
    },
    [config, names, t],
  );

  useEffect(() => {
    preloadClassic();
  }, []);

  const stateRef = useRef(state);
  stateRef.current = state;

  const apply = useCallback((seat: number, cardId: string) => {
    const prev = stateRef.current;
    if (prev.phase !== 'playing' || prev.turn !== seat) return;
    const next = playCard(prev, seat, cardId);
    stateRef.current = next;
    setState(next);
    setSelected(null);
    const ev = next.lastEvent;
    if (ev?.type === 'capture' && ev.taken) {
      const key = ++eventKey.current;
      setSweep({ key, cards: ev.taken, to: seatPos(prev.config.players, seat) });
      if (ev.pisti) setBanner({ key, points: ev.pisti });
    }
  }, []);

  // Bot hamleleri
  useEffect(() => {
    if (state.phase !== 'playing' || state.turn === MY_SEAT) return;
    const seat = state.turn;
    const id = window.setTimeout(() => {
      const card = chooseCard(stateRef.current, seat, cryptoRng, 'normal');
      apply(seat, card.id);
    }, 650 + Math.random() * 500);
    return () => window.clearTimeout(id);
  }, [state, apply]);

  // Gecici efektleri temizle
  useEffect(() => {
    if (!sweep) return;
    const id = window.setTimeout(() => setSweep((s) => (s?.key === sweep.key ? null : s)), 700);
    return () => window.clearTimeout(id);
  }, [sweep]);
  useEffect(() => {
    if (!banner) return;
    const id = window.setTimeout(() => setBanner((b) => (b?.key === banner.key ? null : b)), 1500);
    return () => window.clearTimeout(id);
  }, [banner]);

  const myTurn = state.phase === 'playing' && state.turn === MY_SEAT;
  const myHand = state.hands[MY_SEAT];

  const onCardTap = (card: Card) => {
    if (!myTurn) return;
    if (selected === card.id) apply(MY_SEAT, card.id);
    else setSelected(card.id);
  };

  const restart = () => {
    setState(newGame(config, cryptoRng, config.players - 1));
    setSelected(null);
  };

  const lastPlayedSeat = state.lastEvent?.type === 'play' ? state.lastEvent.seat : null;
  const visiblePile = state.pile.slice(-6);
  const hiddenInView = Math.max(0, state.pileHidden - (state.pile.length - visiblePile.length));

  const opponents = Array.from({ length: n }, (_, s) => s).filter((s) => s !== MY_SEAT);

  return (
    <div className={`pisti pisti--p${n}`}>
      {/* Ust bar */}
      <header className="gbar">
        <button className="iconbtn" onClick={() => setConfirmExit(true)} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="gbar__scores">
          {state.totals.map((total, side) => (
            <div key={side} className={`scorechip ${side === sideOf(config, MY_SEAT) ? 'scorechip--me' : ''}`}>
              <span className="scorechip__name">{sideLabel(side)}</span>
              <span className="scorechip__val">{formatNumber(total, i18n.language)}</span>
            </div>
          ))}
          <div className="gbar__target">
            {t('pisti.target')} {config.target}
          </div>
        </div>
        <button className="iconbtn" onClick={() => setShowHelp(true)} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      {/* Masa */}
      <section className="ptable-wrap">
        {opponents.map((seat) => (
          <Seat
            key={seat}
            pos={seatPos(n, seat)}
            name={names[seat]}
            bot={isBot(seat)}
            active={state.phase === 'playing' && state.turn === seat}
            cards={state.hands[seat].length}
            captured={state.captured[seat].length}
            pisti={state.pistiPoints[seat]}
            team={config.teams ? (sideOf(config, seat) === sideOf(config, MY_SEAT) ? 'mate' : 'rival') : undefined}
            t={t}
          />
        ))}

        <div className="ptable">
          <div className="ptable__felt">
            <div className="felt-emblem" aria-hidden="true" />
            <div className="deck" aria-label={t('pisti.deck')}>
              {state.deck.length > 0 && (
                <>
                  <PlayingCard faceDown className="deck__card deck__card--2" />
                  <PlayingCard faceDown className="deck__card deck__card--1" />
                  <PlayingCard faceDown className="deck__card" />
                  <span className="deck__count">{state.deck.length}</span>
                </>
              )}
            </div>

            <div className="pile">
              {visiblePile.map((c, i) => {
                const hidden = i < hiddenInView;
                const isTop = i === visiblePile.length - 1;
                const fromCls = isTop && lastPlayedSeat !== null && state.lastEvent?.card.id === c.id ? `from-${seatPos(n, lastPlayedSeat)}` : '';
                return (
                  <div key={c.id} className={`pile__card ${fromCls}`} style={{ ['--r' as string]: `${tilt(c.id)}deg`, zIndex: i }}>
                    <PlayingCard card={c} faceDown={hidden} />
                  </div>
                );
              })}
              {sweep && (
                <div key={sweep.key} className={`sweep sweep--${sweep.to}`}>
                  {sweep.cards.slice(-4).map((c, i) => (
                    <div key={c.id} className="pile__card" style={{ ['--r' as string]: `${tilt(c.id)}deg`, zIndex: i }}>
                      <PlayingCard card={c} />
                    </div>
                  ))}
                </div>
              )}
              {state.pile.length === 0 && !sweep && <div className="pile__empty">{t('pisti.emptyPile')}</div>}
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

      {/* Benim alanim */}
      <section className={`me ${myTurn ? 'me--turn' : ''}`}>
        <div className="me__info">
          <div className={`plate ${myTurn ? 'plate--active' : ''}`}>
            <span className={`avatar ${myTurn ? 'avatar--turn' : ''}`}>{names[MY_SEAT].slice(0, 1)}</span>
            <span className="plate__meta">
              <span className="plate__name">{names[MY_SEAT]}</span>
              {state.pistiPoints[MY_SEAT] > 0 && (
                <span className="plate__stat">
                  {t('pisti.pisti')} +{state.pistiPoints[MY_SEAT]}
                </span>
              )}
            </span>
          </div>
          <Won count={state.captured[MY_SEAT].length} label={t('pisti.taken')} />
          <span className={`me__hint ${myTurn ? 'me__hint--on' : ''}`}>
            {myTurn ? (selected ? t('pisti.tapAgain') : t('pisti.yourTurn')) : state.phase === 'playing' ? t('pisti.waiting', { name: names[state.turn] }) : ''}
          </span>
        </div>
        <div className="hand" style={{ ['--n' as string]: myHand.length }}>
          {myHand.map((c, i) => {
            const mid = (myHand.length - 1) / 2;
            const capture = myTurn && wouldCapture(state.pile, c);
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

      {/* El sonu / oyun sonu */}
      {state.phase !== 'playing' && state.lastHandScores && (
        <Modal title={state.phase === 'gameOver' ? t('pisti.gameOver') : t('pisti.handOver', { n: state.handNo })}>
          {state.phase === 'gameOver' && (
            <p className={`result ${state.winnerSide === sideOf(config, MY_SEAT) ? 'result--win' : 'result--lose'}`}>
              {state.winnerSide === sideOf(config, MY_SEAT) ? t('pisti.youWon') : t('pisti.winnerIs', { name: sideLabel(state.winnerSide!) })}
            </p>
          )}
          <table className="scoretable">
            <thead>
              <tr>
                <th />
                {state.lastHandScores.map((_, side) => (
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
                  {state.lastHandScores!.map((s, side) => (
                    <td key={side}>{s[key]}</td>
                  ))}
                </tr>
              ))}
              <tr className="scoretable__sum">
                <td>{t('pisti.score.hand')}</td>
                {state.lastHandScores.map((s, side) => (
                  <td key={side}>{s.total}</td>
                ))}
              </tr>
              <tr className="scoretable__total">
                <td>{t('pisti.score.total')}</td>
                {state.totals.map((v, side) => (
                  <td key={side}>{v}</td>
                ))}
              </tr>
            </tbody>
          </table>
          <div className="modal__actions">
            {state.phase === 'gameOver' ? (
              <>
                <button className="btn btn--ghost" onClick={onExit}>
                  {t('common.backToMenu')}
                </button>
                <button className="btn" onClick={restart}>
                  {t('pisti.playAgain')}
                </button>
              </>
            ) : (
              <button className="btn" onClick={() => setState((s) => nextHand(s, cryptoRng))}>
                {t('pisti.nextHand')}
              </button>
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
          <p>{t('pisti.leaveText')}</p>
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

function Seat({ pos, name, bot, active, cards, captured, pisti, team, t }: SeatProps) {
  return (
    <div className={`seat seat--${pos} ${active ? 'seat--active' : ''}`}>
      <div className={`plate ${active ? 'plate--active' : ''} ${team ? `plate--${team}` : ''}`}>
        <span className={`avatar ${active ? 'avatar--turn' : ''}`}>{name.slice(0, 1)}</span>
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

/** Oyuncunun aldigi kartlar: kucuk kapali deste + sayi. */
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
