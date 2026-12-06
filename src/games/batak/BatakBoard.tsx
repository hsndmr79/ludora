// Batak masasi: 4 kisilik yesil cuha, ortada el (dort kart), koz madalyonu, altin cerceveli ihale ve koz
// paneli, puan tablosu. Bota karsi ve cevrimici ayni ekrani kullanir. Pisti'nin masa/kart/koltuk stilleri
// (pisti.css) ortak kullanilir; Batak'a ozel parcalar batak.css'te.
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { Card, Suit } from '../cards';
import { PlayingCard } from '../../ui/cards/PlayingCard';
import { SuitMark } from '../../ui/cards/SuitIcon';
import { preloadClassic } from '../../ui/cards/deck';
import { Modal } from '../../ui/Modal';
import { SeatFace } from '../../ui/SeatFace';
import { ShareMoment } from '../../ui/ShareMoment';
import { BigMoment, useTurnClock, WinFx } from '../../ui/Celebrate';
import { AutoPilot, type AutoPilotProps } from '../../ui/AutoPilot';
import { TeaGlass } from '../../ui/TeaGlass';
import { canPass, highestBid, legalCards, MAX_BID, minBid, PLAYERS, type BatakState, type TrickCard } from './engine';
import '../pisti/pisti.css';
import './batak.css';

import { EmojiText } from '../../ui/Emoji';
type Pos = 'bottom' | 'right' | 'top' | 'left';
const POS: Pos[] = ['bottom', 'right', 'top', 'left'];
const SUITS: Suit[] = ['S', 'H', 'D', 'C'];

interface Props {
  state: BatakState;
  mySeat: number;
  names: string[];
  bots: boolean[];
  deadline?: number | null;
  onBid: (bid: number) => void;
  onTrump: (suit: Suit) => void;
  onPlay: (cardId: string) => void;
  onNextHand?: () => void;
  onRestart?: () => void;
  onExit: () => void;
  autopilot?: AutoPilotProps;
  endNote?: React.ReactNode;
  leaveText?: string;
  busy?: boolean;
}

export function BatakBoard({ state, mySeat, names, bots, deadline, onBid, onTrump, onPlay, onNextHand, onRestart, onExit, autopilot, endNote, leaveText, busy }: Props) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  /** Masada gosterimi biten (kazanana kaymis) elin hamle numarasi. */
  const [doneTrick, setDoneTrick] = useState<number | null>(null);
  const [moment, setMoment] = useState<{ k: number; text: string; tone: 'gold' | 'red' | 'green' } | null>(null);
  const disp = (seat: number) => (seat - mySeat + PLAYERS) % PLAYERS;
  const pos = (seat: number) => POS[disp(seat)];

  useEffect(() => {
    preloadClassic();
  }, []);
  useEffect(() => {
    if (!deadline) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [deadline]);
  useTurnClock(deadline);
  const secondsLeft = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;

  // Tamamlanan el: kartlar kisa sure masada kalir, sonra kazanana kayar
  const seen = useRef(state.moves);
  useEffect(() => {
    if (state.moves === seen.current) return;
    seen.current = state.moves;
    setSelected(null);
    const ev = state.lastEvent;
    if (ev?.type === 'trump' && ev.suit) setMoment({ k: state.moves, text: `${t('batak.trump')}: ${t(`batak.suit.${ev.suit}`)}`, tone: 'gold' });
  }, [state.moves]); // eslint-disable-line react-hooks/exhaustive-deps
  // Biten el ayni cizimde dogrudan durumdan okunur (arada bos kare olmasin: yoksa kartlar bastan canlanir).
  // Kartlar kisa sure masada kalir, sonra kazanana kayar; yeni el baslayinca zaten kalkar.
  const shownTrick: { cards: TrickCard[]; winner: number; key: number } | null =
    !state.trick.length && state.lastEvent?.type === 'trick' && state.lastTrick && doneTrick !== state.moves ? { ...state.lastTrick, key: state.moves } : null;
  useEffect(() => {
    if (!shownTrick) return;
    const k = shownTrick.key;
    const id = window.setTimeout(() => setDoneTrick(k), 1500);
    return () => window.clearTimeout(id);
  }, [shownTrick?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const myTurn = state.turn === mySeat && !busy;
  const playing = state.phase === 'play';
  const legal = useMemo(() => new Set(playing && myTurn ? legalCards(state, mySeat).map((c) => c.id) : []), [state, mySeat, myTurn, playing]);
  const myHand = state.hands[mySeat] ?? [];
  const onCardTap = (c: Card) => {
    if (!playing || !myTurn || !legal.has(c.id)) return;
    if (selected === c.id) {
      setSelected(null);
      onPlay(c.id);
    } else setSelected(c.id);
  };

  const bidderName = state.bidder !== null ? names[state.bidder] : null;
  const sec = secondsLeft !== null ? ` · ${secondsLeft} ${t('online.sec')}` : '';
  const hint = (() => {
    if (state.phase === 'handOver' || state.phase === 'gameOver') return '';
    if (state.turn !== mySeat) {
      const w = state.phase === 'bid' ? 'batak.waitBid' : state.phase === 'trump' ? 'batak.waitTrump' : 'batak.waiting';
      return t(w, { name: names[state.turn] }) + (secondsLeft !== null && !bots[state.turn] ? ` · ${secondsLeft}` : '');
    }
    if (state.phase === 'bid') return t('batak.yourBid') + sec;
    if (state.phase === 'trump') return t('batak.pickTrump') + sec;
    return (selected ? t('pisti.tapAgain') : t('pisti.yourTurn')) + sec;
  })();

  const trick = state.trick.length ? state.trick : (shownTrick?.cards ?? []);
  const sweepTo = !state.trick.length && shownTrick ? pos(shownTrick.winner) : null;
  const last = state.lastHand;

  return (
    <div className="pisti pisti--p4 batak">
      <header className="gbar">
        <button className="iconbtn" onClick={() => setConfirmExit(true)} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="gbar__scores">
          <div className="gbar__target">{t('batak.handOf', { n: state.handNo, total: state.config.hands })}</div>
          {state.bidder !== null && (
            <div className="bcontract">
              <span>{bidderName}</span>
              <b>{state.bid}</b>
              {state.trump && <SuitMark suit={state.trump} size={16} />}
            </div>
          )}
        </div>
        <button className="iconbtn" onClick={() => setShowHelp(true)} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <section className="ptable-wrap">
        {[1, 2, 3].map((d) => {
          const seat = (mySeat + d) % PLAYERS;
          return <BSeat key={seat} seat={seat} pos={POS[d]} state={state} name={names[seat]} bot={bots[seat]} t={t} />;
        })}
        <div className="ptable">
          <div className="ptable__felt">
            <div className="felt-emblem" aria-hidden="true" />
            {state.trump && (
              <div className="btrump" title={t('batak.trump')}>
                <SuitMark suit={state.trump} size={26} />
                <small>{t('batak.trump')}</small>
              </div>
            )}
            {/* Ayni kutu kalir (yeniden olusturulmaz): onceki 3 kart tekrar "atilmis" gibi canlanmasin; sadece toplanma eklenir */}
            <div className={`btrick ${sweepTo ? `btrick--sweep btrick--to-${sweepTo}` : ''}`} key="trick">
              {trick.map((tc) => (
                <div key={tc.card.id} className={`btrick__card btrick__card--${pos(tc.seat)} ${shownTrick && !state.trick.length && tc.seat === shownTrick.winner ? 'is-win' : ''}`}>
                  <PlayingCard card={tc.card} />
                </div>
              ))}
            </div>
            {state.phase === 'bid' && (
              <div className="bbids" aria-live="polite">
                {highestBid(state) > 0 ? t('batak.highBid', { n: highestBid(state) }) : t('batak.noBidYet')}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className={`me ${myTurn && state.phase !== 'handOver' ? 'me--turn' : ''}`}>
        {myTurn && state.phase === 'bid' && <BidPanel state={state} seat={mySeat} onBid={onBid} t={t} />}
        {myTurn && state.phase === 'trump' && <TrumpPanel hand={myHand} onTrump={onTrump} t={t} />}
        <div className="me__info">
          <div className={`plate ${myTurn ? 'plate--active' : ''}`}>
            <span data-seat={mySeat} className={`avatar ${state.turn === mySeat ? 'avatar--turn' : ''}`}>
              <SeatFace name={names[mySeat]} me />
            </span>
            <span className="plate__meta">
              <span className="plate__name">{names[mySeat]}</span>
              <span className="plate__stat">
                {t('batak.pts', { n: state.scores[mySeat] })} · {t('batak.tricksN', { n: state.tricks[mySeat] })}
                {state.bidder === mySeat ? ` / ${state.bid}` : ''}
              </span>
            </span>
          </div>
          {autopilot && <AutoPilot {...autopilot} />}
          <TeaGlass />
          <span className={`me__hint ${myTurn && state.phase !== 'handOver' && state.phase !== 'gameOver' ? 'me__hint--on' : ''}`}>{hint}</span>
        </div>
        <div className="hand bhand" style={{ ['--n' as string]: myHand.length }}>
          {myHand.map((c, i) => {
            const mid = (myHand.length - 1) / 2;
            const ok = legal.has(c.id);
            return (
              <button
                key={c.id}
                className={`hand__card ${selected === c.id ? 'is-selected' : ''} ${playing && myTurn ? (ok ? 'is-legal' : 'is-illegal') : 'is-idle'}`}
                style={{ ['--i' as string]: i, ['--rot' as string]: `${(i - mid) * 2.6}deg`, ['--lift' as string]: `${Math.abs(i - mid) * 2.2}px` }}
                onClick={() => onCardTap(c)}
                aria-pressed={selected === c.id}
                aria-disabled={!ok}
              >
                <PlayingCard card={c} />
              </button>
            );
          })}
        </div>
      </section>

      {moment && <BigMoment key={moment.k} text={moment.text} tone={moment.tone} />}
      {state.phase === 'gameOver' && state.winner !== null && <WinFx win={state.winner === mySeat} />}
      {(state.phase === 'handOver' || state.phase === 'gameOver') && last && (
        <Modal title={state.phase === 'gameOver' ? t('pisti.gameOver') : t('pisti.handOver', { n: state.handNo })}>
          <p className={`result ${last.made ? 'result--win' : 'result--lose'}`}>
            {last.made ? t('batak.made', { name: names[last.bidder], n: last.bid }) : t('batak.sank', { name: names[last.bidder], n: last.bid })}
          </p>
          <table className="scoretable btable">
            <thead>
              <tr>
                <th />
                <th>{t('batak.colTricks')}</th>
                <th>{t('batak.colHand')}</th>
                <th>{t('batak.colTotal')}</th>
              </tr>
            </thead>
            <tbody>
              {names.map((n, i) => (
                <tr key={i} className={i === state.winner && state.phase === 'gameOver' ? 'is-best' : ''}>
                  <td>
                    {n}
                    {i === last.bidder && (
                      <em className="btable__bid">
                        {last.bid}
                        <SuitMark suit={last.trump} size={11} />
                      </em>
                    )}
                  </td>
                  <td>{last.tricks[i]}</td>
                  <td className={last.deltas[i] > 0 ? 'is-plus' : last.deltas[i] < 0 ? 'is-minus' : ''}>{last.deltas[i] > 0 ? `+${last.deltas[i]}` : last.deltas[i]}</td>
                  <td>
                    <b>{state.scores[i]}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {state.phase === 'gameOver' && state.winner !== null && (
            <p className={`result ${state.winner === mySeat ? 'result--win' : 'result--lose'}`}>{state.winner === mySeat ? <EmojiText text={t('pisti.youWon')} /> : t('pisti.winnerIs', { name: names[state.winner] })}</p>
          )}
          {state.phase === 'gameOver' && endNote}
          <div className="modal__actions">
            {state.phase === 'gameOver' ? (
              <>
                <button className="btn btn--ghost" onClick={onExit}>
                  {onRestart ? t('common.backToMenu') : t('online.backToLobby')}
                </button>
                {state.winner === mySeat && <ShareMoment info={{ game: 'batak', won: true, headline: t('share.iWon'), detail: state.scores.join(' – ') }} />}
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
        <Modal title={t('batak.rulesTitle')} onClose={() => setShowHelp(false)}>
          <ul className="rules">
            {(t('batak.rules', { returnObjects: true }) as string[]).map((r, i) => (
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
          <p>{leaveText ?? t('pisti.leaveText')}</p>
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

type T = TFunction;

function BSeat({ seat, pos, state, name, bot, t }: { seat: number; pos: Pos; state: BatakState; name: string; bot: boolean; t: T }) {
  const active = state.turn === seat && state.phase !== 'handOver' && state.phase !== 'gameOver';
  const bid = state.bids[seat];
  const cards = state.hands[seat]?.length ?? 0;
  return (
    <div className={`seat seat--${pos} ${active ? 'seat--active' : ''}`}>
      <div className={`plate ${active ? 'plate--active' : ''} ${state.bidder === seat ? 'plate--bidder' : ''}`}>
        <span data-seat={seat} className={`avatar ${active ? 'avatar--turn' : ''}`}>
          <SeatFace name={name} />
        </span>
        <span className="plate__meta">
          <span className="plate__name">
            {name}
            {bot && <em className="botbadge">{t('common.bot')}</em>}
          </span>
          <span className="plate__stat bstat">
            <span>{t('batak.pts', { n: state.scores[seat] })}</span>
            <span className="bstat__tricks">{t('batak.tricksN', { n: state.tricks[seat] })}</span>
          </span>
        </span>
      </div>
      {state.phase === 'bid' && bid !== null && <span className={`bbubble ${bid === 0 ? 'is-pass' : ''}`}>{bid === 0 ? t('batak.pass') : bid}</span>}
      {state.bidder === seat && state.phase !== 'bid' && (
        <span className="bbubble is-bidder">
          {state.bid}
          {state.trump && <SuitMark suit={state.trump} size={12} />}
        </span>
      )}
      <div className="seat__row">
        <div className="seat__hand">
          {Array.from({ length: Math.min(cards, 13) }, (_, i) => (
            <PlayingCard key={i} faceDown className="seat__card" />
          ))}
        </div>
      </div>
    </div>
  );
}

function BidPanel({ state, seat, onBid, t }: { state: BatakState; seat: number; onBid: (n: number) => void; t: T }) {
  const min = minBid(state);
  const opts = Array.from({ length: MAX_BID - 4 }, (_, i) => i + 5);
  return (
    <div className="bpanel" role="dialog" aria-label={t('batak.bidTitle')}>
      <strong className="bpanel__title">{t('batak.bidTitle')}</strong>
      <div className="bpanel__grid">
        {opts.map((n) => (
          <button key={n} className="bpanel__num" disabled={n < min} onClick={() => onBid(n)}>
            {n}
          </button>
        ))}
        <button className="bpanel__pass" disabled={!canPass(state, seat)} onClick={() => onBid(0)}>
          {t('batak.pass')}
        </button>
      </div>
      {!canPass(state, seat) && <small className="bpanel__note">{t('batak.mustBid')}</small>}
    </div>
  );
}

function TrumpPanel({ hand, onTrump, t }: { hand: Card[]; onTrump: (s: Suit) => void; t: T }) {
  return (
    <div className="bpanel" role="dialog" aria-label={t('batak.pickTrump')}>
      <strong className="bpanel__title">{t('batak.pickTrump')}</strong>
      <div className="bpanel__suits">
        {SUITS.map((s) => (
          <button key={s} className="bpanel__suit" onClick={() => onTrump(s)}>
            <SuitMark suit={s} size={34} />
            <span>{t(`batak.suit.${s}`)}</span>
            <small>{t('batak.cardsN', { n: hand.filter((c) => c.suit === s).length })}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
