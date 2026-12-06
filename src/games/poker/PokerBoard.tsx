// Poker (Texas Hold'em) masasi: oval yesil cuha, 4-6 koltuk, Dealer (D) dugmesi, parlak 3D casino jetonlari,
// ortada pot ve 5 ortak kart (Flop / Turn / River). Altta fiziksel basma hissli aksiyon cubugu:
// Pas Gec, Kontrol/Gor, Artir (kaydirmali bahis cubugu) ve All-In. Bota karsi ve cevrimici ayni ekran.
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Card } from '../cards';
import { PlayingCard } from '../../ui/cards/PlayingCard';
import { preloadClassic } from '../../ui/cards/deck';
import { Modal } from '../../ui/Modal';
import { SeatFace } from '../../ui/SeatFace';
import { ShareMoment } from '../../ui/ShareMoment';
import { BigMoment, useTurnClock, WinFx } from '../../ui/Celebrate';
import { AutoPilot, type AutoPilotProps } from '../../ui/AutoPilot';
import { formatCompact, formatNumber } from '../../ui/format';
import { bestHand } from './hand';
import { legalOf, pot, type PokerActionType, type PokerState } from './engine';
import '../pisti/pisti.css';
import './poker.css';

import { EmojiText } from '../../ui/Emoji';
/** Ekrandaki koltuk yerleri (ben her zaman alttayim; sira saat yonunun tersine: sag, ust, sol). */
const LAYOUT: Record<number, string[]> = {
  2: ['b', 't'],
  3: ['b', 'r', 'l'],
  4: ['b', 'r', 't', 'l'],
  5: ['b', 'rb', 'rt', 'lt', 'lb'],
  6: ['b', 'rb', 'rt', 't', 'lt', 'lb'],
};

interface Props {
  state: PokerState;
  mySeat: number;
  names: string[];
  bots: boolean[];
  /** El sonunda acilan rakip kartlari (cevrimici); bota karsi oyunda state.hole kullanilir. */
  revealed?: (Card[] | null)[];
  deadline?: number | null;
  onAction: (type: PokerActionType, amount?: number) => void;
  onNextHand?: () => void;
  onRestart?: () => void;
  onExit: () => void;
  autopilot?: AutoPilotProps;
  endNote?: React.ReactNode;
  leaveText?: string;
  busy?: boolean;
}

/** Miktari renkli jeton yiginina cevirir (en fazla 6 jeton). */
function chipsOf(amount: number): number[] {
  const den = [1000, 500, 100, 25, 5, 1];
  const out: number[] = [];
  let rest = amount;
  for (const d of den) {
    while (rest >= d && out.length < 6) {
      out.push(d);
      rest -= d;
    }
  }
  return out.reverse();
}

export function ChipStack({ amount, className = '' }: { amount: number; className?: string }) {
  if (amount <= 0) return null;
  return (
    <span className={`chips ${className}`} aria-hidden="true">
      {chipsOf(amount).map((d, i) => (
        <i key={i} className={`chip3d chip3d--${d}`} style={{ ['--k' as string]: i }} />
      ))}
    </span>
  );
}

export function PokerBoard({ state, mySeat, names, bots, revealed, deadline, onAction, onNextHand, onRestart, onExit, autopilot, endNote, leaveText, busy }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const P = state.config.players;
  const layout = LAYOUT[P] ?? LAYOUT[6];
  const disp = (seat: number) => (seat - mySeat + P) % P;
  const [showHelp, setShowHelp] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [raising, setRaising] = useState(false);
  const [raiseTo, setRaiseTo] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [moment, setMoment] = useState<{ k: number; text: string; tone: 'gold' | 'red' | 'green' } | null>(null);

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

  const myTurn = state.phase === 'betting' && state.turn === mySeat && !busy;
  const L = useMemo(() => legalOf(state, mySeat), [state, mySeat]);
  useEffect(() => {
    setRaising(false);
    setRaiseTo(L.minTo);
  }, [state.moves]); // eslint-disable-line react-hooks/exhaustive-deps

  // Buyuk anlar: all-in, buyuk el
  const seen = useRef(state.moves);
  useEffect(() => {
    if (state.moves === seen.current) return;
    seen.current = state.moves;
    const ev = state.lastEvent;
    if (ev?.type === 'allin') setMoment({ k: state.moves, text: `${names[ev.seat]}: ALL-IN!`, tone: 'red' });
    if (ev?.type === 'win' && state.result?.showdown) {
      const top = state.result.pots[0];
      const h = top?.hand;
      if (h && ['full', 'quads', 'straightFlush', 'royal'].includes(h)) setMoment({ k: state.moves, text: t(`poker.hand.${h}`), tone: 'gold' });
    }
  }, [state.moves]); // eslint-disable-line react-hooks/exhaustive-deps

  const holeOf = (seat: number): Card[] | null => {
    if (seat === mySeat) return state.hole[seat];
    if (revealed) return revealed[seat] ?? null;
    if (state.phase !== 'betting' && state.result?.showdown && state.result.shown.some((x) => x.seat === seat)) return state.hole[seat];
    return null;
  };
  const myCards = state.hole[mySeat] ?? [];
  const myHandName = myCards.length === 2 && !state.out[mySeat] ? bestName([...myCards, ...state.board]) : null;
  const winners = new Set(state.phase !== 'betting' ? (state.result?.pots.flatMap((p) => p.winners) ?? []) : []);
  const bestIds = new Set(state.phase !== 'betting' ? (state.result?.shown.filter((x) => winners.has(x.seat)).flatMap((x) => x.best) ?? []) : []);
  const totalPot = state.phase === 'betting' ? pot(state) : (state.result?.pots.reduce((a, p) => a + p.amount, 0) ?? 0);
  const potBeforeBets = totalPot - (state.phase === 'betting' ? state.bets.reduce((a, b) => a + b, 0) : 0);
  const step = state.sb;
  const potRaise = (frac: number) => Math.max(L.minTo, Math.min(L.maxTo, Math.round((state.currentBet + (pot(state) + L.toCall) * frac) / step) * step));

  const status = (() => {
    if (state.phase === 'gameOver') return '';
    if (state.phase === 'handOver') return winLine();
    if (state.out[mySeat]) return t('poker.busted');
    if (state.turn !== mySeat) return t('poker.waiting', { name: names[state.turn] }) + (secondsLeft !== null && !bots[state.turn] ? ` · ${secondsLeft}` : '');
    return t('pisti.yourTurn') + (secondsLeft !== null ? ` · ${secondsLeft} ${t('online.sec')}` : '');
  })();
  function winLine() {
    const r = state.result;
    if (!r) return '';
    const p = r.pots[0];
    if (!p) return '';
    const who = p.winners.map((w) => names[w]).join(' & ');
    return p.hand ? t('poker.wonWith', { name: who, hand: t(`poker.hand.${p.hand}`), n: formatNumber(p.amount, lang) }) : t('poker.wonPot', { name: who, n: formatNumber(p.amount, lang) });
  }

  return (
    <div className={`pisti poker poker--p${P}`}>
      <header className="gbar">
        <button className="iconbtn" onClick={() => setConfirmExit(true)} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="gbar__scores">
          <div className="gbar__target">{t('poker.blinds', { sb: state.sb, bb: state.bb })}</div>
          <div className="gbar__target">{t('poker.handN', { n: state.handNo, max: state.config.maxHands })}</div>
        </div>
        <button className="iconbtn" onClick={() => setShowHelp(true)} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <section className="ptable-wrap">
        <div className="ptable pk-table">
          <div className="ptable__felt">
            <div className="felt-emblem" aria-hidden="true" />
            <div className="pk-center">
              <div className="pk-pot">
                <ChipStack amount={potBeforeBets} className="chips--pot" />
                <span className="pk-pot__label">{t('poker.pot')}</span>
                <b className="pk-pot__val">{formatNumber(totalPot, lang)}</b>
              </div>
              <div className="pk-board">
                {Array.from({ length: 5 }, (_, i) => {
                  const c = state.board[i];
                  return (
                    <div key={i} className={`pk-board__slot ${c ? 'is-on' : ''} ${c && bestIds.has(c.id) ? 'is-best' : ''}`} style={{ ['--d' as string]: `${(i < 3 ? i : 0) * 120}ms` }}>
                      {c && <PlayingCard key={c.id} card={c} />}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        {Array.from({ length: P }, (_, seat) => seat)
          .filter((seat) => seat !== mySeat)
          .map((seat) => (
            <PSeat
              key={seat}
              seat={seat}
              at={layout[disp(seat)]}
              name={names[seat]}
              bot={bots[seat]}
              state={state}
              cards={holeOf(seat)}
              win={winners.has(seat)}
              bestIds={bestIds}
              lang={lang}
            />
          ))}
        {/* Benim bahsim ve D dugmem masada */}
        <div className="pk-mybet">
          {state.dealer === mySeat && <span className="pk-dealer">D</span>}
          {state.bets[mySeat] > 0 && (
            <span className="pk-bet">
              <ChipStack amount={state.bets[mySeat]} />
              <b>{formatNumber(state.bets[mySeat], lang)}</b>
            </span>
          )}
        </div>
      </section>

      <section className={`me pk-me ${myTurn ? 'me--turn' : ''}`}>
        <div className="me__info">
          <div className={`plate ${myTurn ? 'plate--active' : ''} ${winners.has(mySeat) ? 'plate--win' : ''}`}>
            <span data-seat={mySeat} className={`avatar ${state.turn === mySeat && state.phase === 'betting' ? 'avatar--turn' : ''}`}>
              <SeatFace name={names[mySeat]} me />
            </span>
            <span className="plate__meta">
              <span className="plate__name">{names[mySeat]}</span>
              <span className="plate__stat pk-stack">
                <i className="chip3d chip3d--100 chip3d--mini" aria-hidden="true" /> {formatNumber(state.stacks[mySeat], lang)}
              </span>
            </span>
          </div>
          <div className={`pk-hole ${state.folded[mySeat] ? 'is-folded' : ''}`}>
            {myCards.map((c, i) => (
              <div key={c.id} className={`pk-hole__card ${bestIds.has(c.id) ? 'is-best' : ''}`} style={{ ['--i' as string]: i }}>
                <PlayingCard card={c} />
              </div>
            ))}
            {myHandName && !state.folded[mySeat] && <span className="pk-handname">{t(`poker.hand.${myHandName}`)}</span>}
          </div>
          {autopilot && <AutoPilot {...autopilot} />}
        </div>
        <p className={`pk-status ${myTurn ? 'is-on' : ''}`}>{status}</p>
        {state.phase === 'betting' && !state.out[mySeat] && !state.folded[mySeat] && (
          <div className={`pk-actions ${myTurn ? '' : 'is-wait'}`}>
            {raising && myTurn && L.canRaise ? (
              <div className="pk-raise">
                <div className="pk-raise__top">
                  <button className="pk-quick" onClick={() => setRaiseTo(potRaise(0.5))}>
                    ½ {t('poker.pot')}
                  </button>
                  <button className="pk-quick" onClick={() => setRaiseTo(potRaise(1))}>
                    {t('poker.pot')}
                  </button>
                  <button className="pk-quick" onClick={() => setRaiseTo(Math.max(L.minTo, Math.min(L.maxTo, state.bb * 3 + state.currentBet)))}>
                    3×BB
                  </button>
                  <b className="pk-raise__val">{formatNumber(raiseTo, lang)}</b>
                </div>
                <input
                  className="pk-slider"
                  type="range"
                  min={L.minTo}
                  max={L.maxTo}
                  step={step}
                  value={raiseTo}
                  onChange={(e) => setRaiseTo(Math.min(L.maxTo, Math.max(L.minTo, Number(e.target.value))))}
                  aria-label={t('poker.raise')}
                  style={{ ['--p' as string]: `${((raiseTo - L.minTo) / Math.max(1, L.maxTo - L.minTo)) * 100}%` }}
                />
                <div className="pk-raise__btns">
                  <button className="pkbtn pkbtn--ghost" onClick={() => setRaising(false)}>
                    {t('common.cancel')}
                  </button>
                  <button className="pkbtn pkbtn--raise" onClick={() => onAction(raiseTo >= L.maxTo ? 'allin' : 'raise', raiseTo)}>
                    {t('poker.raiseTo', { n: formatCompact(raiseTo, lang) })}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button className="pkbtn pkbtn--fold" disabled={!myTurn} onClick={() => onAction('fold')}>
                  {t('poker.fold')}
                </button>
                {L.canCheck ? (
                  <button className="pkbtn pkbtn--call" disabled={!myTurn} onClick={() => onAction('check')}>
                    {t('poker.check')}
                  </button>
                ) : (
                  <button className="pkbtn pkbtn--call" disabled={!myTurn} onClick={() => onAction('call')}>
                    {t('poker.call')}
                    <small>{formatCompact(L.toCall, lang)}</small>
                  </button>
                )}
                <button className="pkbtn pkbtn--raise" disabled={!myTurn || !L.canRaise || L.minTo >= L.maxTo} onClick={() => (setRaiseTo(L.minTo), setRaising(true))}>
                  {L.canCheck ? t('poker.bet') : t('poker.raise')}
                </button>
                <button className="pkbtn pkbtn--allin" disabled={!myTurn} onClick={() => onAction('allin')}>
                  All-In
                </button>
              </>
            )}
          </div>
        )}
        {state.phase === 'handOver' && onNextHand && (
          <div className="pk-actions">
            <button className="pkbtn pkbtn--raise pkbtn--wide" onClick={onNextHand}>
              {t('pisti.nextHand')}
            </button>
          </div>
        )}
      </section>

      {moment && <BigMoment key={moment.k} text={moment.text} tone={moment.tone} />}
      {state.phase === 'gameOver' && state.winner !== null && <WinFx win={state.winner === mySeat} />}
      {state.phase === 'gameOver' && (
        <Modal title={t('pisti.gameOver')}>
          <p className={`result ${state.winner === mySeat ? 'result--win' : 'result--lose'}`}>{state.winner === mySeat ? <EmojiText text={t('pisti.youWon')} /> : t('pisti.winnerIs', { name: names[state.winner ?? 0] })}</p>
          <table className="scoretable">
            <tbody>
              {names
                .map((n, i) => ({ n, i, v: state.stacks[i] }))
                .sort((a, b) => b.v - a.v)
                .map((r, k) => (
                  <tr key={r.i} className={k === 0 ? 'scoretable__total' : ''}>
                    <td>
                      {k + 1}. {r.n}
                    </td>
                    <td>{formatNumber(r.v, lang)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {endNote}
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={onExit}>
              {onRestart ? t('common.backToMenu') : t('online.backToLobby')}
            </button>
            {state.winner === mySeat && <ShareMoment info={{ game: 'poker', won: true, headline: t('share.iWon'), detail: formatNumber(state.stacks[mySeat], lang) }} />}
            {onRestart && (
              <button className="btn" onClick={onRestart}>
                {t('pisti.playAgain')}
              </button>
            )}
          </div>
        </Modal>
      )}

      {showHelp && (
        <Modal title={t('poker.rulesTitle')} onClose={() => setShowHelp(false)}>
          <ul className="rules">
            {(t('poker.rules', { returnObjects: true }) as string[]).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <h4 className="pk-ranks__title">{t('poker.ranksTitle')}</h4>
          <ol className="pk-ranks">
            {(['royal', 'straightFlush', 'quads', 'full', 'flush', 'straight', 'trips', 'twoPair', 'pair', 'high'] as const).map((h) => (
              <li key={h}>
                <b>{t(`poker.hand.${h}`)}</b> <span>{t(`poker.handDesc.${h}`)}</span>
              </li>
            ))}
          </ol>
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

function bestName(cards: Card[]) {
  if (cards.length < 5) {
    // El oncesi: cift var mi
    return cards.length === 2 && cards[0].rank === cards[1].rank ? 'pair' : 'high';
  }
  return bestHand(cards).name;
}

function PSeat({ seat, at, name, bot, state, cards, win, bestIds, lang }: { seat: number; at: string; name: string; bot: boolean; state: PokerState; cards: Card[] | null; win: boolean; bestIds: Set<string>; lang: string }) {
  const { t } = useTranslation();
  const active = state.phase === 'betting' && state.turn === seat;
  const act = state.lastAction[seat];
  const out = state.out[seat];
  const n = state.hole[seat]?.length ?? 0;
  return (
    <div className={`pk-seat pk-seat--${at} ${state.folded[seat] ? 'is-folded' : ''} ${out ? 'is-out' : ''} ${win ? 'is-win' : ''}`}>
      <div className="pk-seat__cards">
        {!out &&
          !state.folded[seat] &&
          (cards
            ? cards.map((c) => (
                <span key={c.id} className={`pk-seat__card is-open ${bestIds.has(c.id) ? 'is-best' : ''}`}>
                  <PlayingCard card={c} />
                </span>
              ))
            : Array.from({ length: n }, (_, i) => (
                <span key={i} className="pk-seat__card">
                  <PlayingCard faceDown />
                </span>
              )))}
      </div>
      <div className={`plate ${active ? 'plate--active' : ''}`}>
        <span data-seat={seat} className={`avatar ${active ? 'avatar--turn' : ''}`}>
          <SeatFace name={name} />
        </span>
        <span className="plate__meta">
          <span className="plate__name">
            {name}
            {bot && <em className="botbadge">{t('common.bot')}</em>}
          </span>
          <span className="plate__stat pk-stack">{out ? t('poker.out') : formatNumber(state.stacks[seat], lang)}</span>
        </span>
      </div>
      {act && state.phase === 'betting' && <span className={`pk-act pk-act--${act}`}>{t(`poker.act.${act}`)}</span>}
      <div className="pk-seat__bet">
        {state.dealer === seat && <span className="pk-dealer">D</span>}
        {state.bets[seat] > 0 && (
          <span className="pk-bet">
            <ChipStack amount={state.bets[seat]} />
            <b>{formatNumber(state.bets[seat], lang)}</b>
          </span>
        )}
      </div>
    </div>
  );
}
