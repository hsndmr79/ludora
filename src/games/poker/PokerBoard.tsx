// Poker (Texas Hold'em) masasi: oval yesil cuha, 4-6 koltuk, Dealer (D) dugmesi, parlak 3D casino jetonlari,
// ortada pot ve 5 ortak kart (Flop / Turn / River). Altta fiziksel basma hissli aksiyon cubugu:
// Pas Gec, Kontrol/Gor, Artir (kaydirmali bahis cubugu) ve All-In. Bota karsi ve cevrimici ayni ekran.
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Card, Suit } from '../cards';
import { suitColor } from '../../ui/cards/SuitIcon';
import { PlayingCard } from '../../ui/cards/PlayingCard';
import { preloadClassic } from '../../ui/cards/deck';
import { Modal } from '../../ui/Modal';
import { SeatFace } from '../../ui/SeatFace';
import { ShareMoment } from '../../ui/ShareMoment';
import { useTurnClock, WinFx } from '../../ui/Celebrate';
import { useSpectating } from '../../online/spectating';
import { AutoPilot, type AutoPilotProps } from '../../ui/AutoPilot';
import { formatNumber } from '../../ui/format';
import { bestHand, type HandName } from './hand';
import { payoutOf } from './payout';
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

/** All-in sonrasi kalan ortak kartlar sirayla acilir: bir sokak bu kadar bekler (ms). */
const STREET_MS = 900;

/** Bir anda kac ms'lik kart acilisi var? Bahis turu normal ilerlediyse 0. */
export function runoutMs(before: number, after: number): number {
  const streets = [3, 4, 5].filter((k) => k > before && k <= after).length;
  return streets === 0 || (streets === 1 && after < 5) ? 0 : streets * STREET_MS + 500;
}

/** Kurallardaki el siralamasi: her el icin ornek bes kart (eli kuran kartlar one cikar). */
const RANKS: { hand: HandName; cards: string; key: number }[] = [
  { hand: 'royal', cards: 'AS KS QS JS 10S', key: 5 },
  { hand: 'straightFlush', cards: '9H 8H 7H 6H 5H', key: 5 },
  { hand: 'quads', cards: 'QS QH QD QC 4D', key: 4 },
  { hand: 'full', cards: 'KS KH KD 7C 7S', key: 5 },
  { hand: 'flush', cards: 'AD 10D 8D 6D 3D', key: 5 },
  { hand: 'straight', cards: '9C 8D 7S 6H 5C', key: 5 },
  { hand: 'trips', cards: '8S 8H 8D KC 3S', key: 3 },
  { hand: 'twoPair', cards: 'JS JD 5H 5C AS', key: 4 },
  { hand: 'pair', cards: '10S 10H KD 6C 2S', key: 2 },
  { hand: 'high', cards: 'AH QC 9S 6D 3C', key: 1 },
];
const SUIT_SIGN: Record<string, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };

function MiniHand({ cards, k }: { cards: string; k: number }) {
  return (
    <span className="pk-mini" aria-hidden="true">
      {cards.split(' ').map((c, i) => {
        const suit = c.slice(-1);
        return (
          <i key={c} className={i < k ? '' : 'is-rest'} style={{ color: suitColor(suit as Suit) }}>
            {c.slice(0, -1)}
            {SUIT_SIGN[suit]}
          </i>
        );
      })}
    </span>
  );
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
  const watching = useSpectating();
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
  const [askAllIn, setAskAllIn] = useState(false);
  const [shout, setShout] = useState<{ seat: number; n: number } | null>(null);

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

  const myTurn = !watching && state.phase === 'betting' && state.turn === mySeat && !busy;
  const L = useMemo(() => legalOf(state, mySeat), [state, mySeat]);
  useEffect(() => {
    setRaising(false);
    setAskAllIn(false);
    setRaiseTo(L.minTo);
  }, [state.moves]); // eslint-disable-line react-hooks/exhaustive-deps

  // Biri all-in olunca yonlendirme satirinda kisa sure yazar (potu ve kartlari ortmez)
  const seen = useRef(state.moves);
  useEffect(() => {
    if (state.moves === seen.current) return;
    seen.current = state.moves;
    const ev = state.lastEvent;
    if (ev?.type !== 'allin' || ev.seat === mySeat) return setShout(null);
    setShout({ seat: ev.seat, n: state.bets[ev.seat] });
    const id = window.setTimeout(() => setShout(null), 1800);
    return () => window.clearTimeout(id);
  }, [state.moves]); // eslint-disable-line react-hooks/exhaustive-deps

  // All-in sonrasi: kalan ortak kartlar tek tek acilir, sonuc ancak ondan sonra gorunur
  const prevBoard = useRef({ hand: state.handNo, n: state.board.length });
  const [runout, setRunout] = useState<{ hand: number; from: number } | null>(null);
  const before = prevBoard.current.hand === state.handNo ? prevBoard.current.n : 0;
  const fresh = state.phase !== 'betting' && !!state.result?.showdown && runoutMs(before, state.board.length) > 0;
  useEffect(() => {
    const p = prevBoard.current;
    const from = p.hand === state.handNo ? p.n : 0;
    prevBoard.current = { hand: state.handNo, n: state.board.length };
    const ms = state.phase !== 'betting' && state.result?.showdown ? runoutMs(from, state.board.length) : 0;
    if (!ms) return setRunout(null);
    setRunout({ hand: state.handNo, from });
    const id = window.setTimeout(() => setRunout(null), ms);
    return () => window.clearTimeout(id);
  }, [state.handNo, state.board.length, state.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const hold = fresh || runout?.hand === state.handNo;
  const openFrom = fresh ? before : (runout?.from ?? 0);
  const ended = state.phase !== 'betting' && !hold;
  /** Sonuc gorunmeden once cipler eski halinde durur (kazanan onceden belli olmasin). */
  const stackOf = (seat: number) => state.stacks[seat] - (hold && state.result ? state.result.net[seat] + state.committed[seat] : 0);
  const slotDelay = (i: number) => (hold ? (i < 3 ? (openFrom === 0 ? i * 120 : 0) : ([3, 4, 5].filter((k) => k > openFrom && k <= i + 1).length - 1) * STREET_MS) : i < 3 ? i * 120 : 0);

  const holeOf = (seat: number): Card[] | null => {
    if (seat === mySeat) return state.hole[seat];
    if (revealed) return revealed[seat] ?? null;
    if (state.phase !== 'betting' && state.result?.showdown && state.result.shown.some((x) => x.seat === seat)) return state.hole[seat];
    return null;
  };
  const myCards = state.hole[mySeat] ?? [];
  const canStillAct = state.phase === 'betting' && !state.out[mySeat] && !state.folded[mySeat] && !state.allIn[mySeat] && !autopilot?.on;
  // El oncesi sadece cift varsa yazar: "Yuksek Kart" orada bir sey anlatmiyor
  const myHandName = myCards.length === 2 && !state.out[mySeat] && !state.folded[mySeat] && !hold ? bestName([...myCards, ...state.board]) : null;
  const payout = ended ? payoutOf(state) : null;
  const winners = new Set(payout?.pots.flatMap((p) => p.winners) ?? []);
  const shownBy = new Map(ended ? (state.result?.shown.map((x) => [x.seat, x]) ?? []) : []);
  const bestIds = new Set((payout?.pots[0]?.winners ?? []).flatMap((w) => shownBy.get(w)?.best ?? []));
  const totalPot = payout ? payout.total : pot(state);
  const potBeforeBets = totalPot - (state.phase === 'betting' ? state.bets.reduce((a, b) => a + b, 0) : 0);
  const step = state.sb;
  const potRaise = (frac: number) => Math.max(L.minTo, Math.min(L.maxTo, Math.round((state.currentBet + (pot(state) + L.toCall) * frac) / step) * step));

  const num = (v: number) => formatNumber(v, lang);
  const status = (() => {
    if (hold) return t('poker.opening');
    if (state.phase !== 'betting') return '';
    if (shout) return `${names[shout.seat]}: ALL-IN! ${num(shout.n)}`;
    const wait = state.turn === mySeat && !watching ? '' : t('poker.waiting', { name: names[state.turn] }) + (secondsLeft !== null && !bots[state.turn] ? ` · ${secondsLeft}` : '');
    if (watching) return wait;
    if (state.out[mySeat]) return t('poker.busted');
    if (state.folded[mySeat]) return `${t('poker.foldedMe')} · ${wait}`;
    if (state.allIn[mySeat]) return `${t('poker.allInMe')} · ${wait}`;
    if (autopilot?.on) return t('autopilot.playing');
    if (wait) return wait;
    return t('pisti.yourTurn') + (secondsLeft !== null ? ` · ${secondsLeft} ${t('online.sec')}` : '');
  })();
  const main = payout?.pots[0];
  const iWon = !!main?.winners.includes(mySeat);
  const title = !main ? '' : main.winners.length > 1 ? t('poker.split', { names: main.winners.map((w) => names[w]).join(', ') }) : iWon ? t('poker.youTook') : t('poker.took', { name: names[main.winners[0]] });
  const myNet = state.result?.net[mySeat] ?? 0;
  const goAllIn = () => (setAskAllIn(false), onAction(L.toCall >= state.stacks[mySeat] ? 'call' : 'allin'));

  return (
    <div className={`pisti poker poker--p${P} poker--duz ${hold ? 'is-opening' : ''} ${ended && state.result?.showdown ? 'is-show' : ''}`}>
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
                <b className="pk-pot__val">{num(totalPot)}</b>
              </div>
              <div className="pk-board">
                {Array.from({ length: 5 }, (_, i) => {
                  const c = state.board[i];
                  return (
                    <div key={i} className={`pk-board__slot ${c ? 'is-on' : ''} ${c && bestIds.has(c.id) ? 'is-best' : ''}`} style={{ ['--d' as string]: `${slotDelay(i)}ms` }}>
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
              stack={stackOf(seat)}
              hand={shownBy.get(seat)?.hand ?? null}
              cards={holeOf(seat)}
              win={winners.has(seat)}
              bestIds={bestIds}
              lang={lang}
            />
          ))}
      </section>

      <section className={`me pk-me ${myTurn ? 'me--turn' : ''}`}>
        <div className="me__info">
          <div className={`plate ${state.out[mySeat] ? 'is-out' : ''} ${myTurn ? 'plate--active' : ''} ${winners.has(mySeat) ? 'plate--win' : ''}`}>
            <span data-seat={mySeat} className={`avatar ${state.turn === mySeat && state.phase === 'betting' ? 'avatar--turn' : ''}`}>
              <SeatFace name={names[mySeat]} me />
            </span>
            <span className="plate__meta">
              <span className="plate__name">{names[mySeat]}</span>
              <span className="plate__stat pk-stack">
                <i className="chip3d chip3d--100 chip3d--mini" aria-hidden="true" /> {num(stackOf(mySeat))}
              </span>
            </span>
            {state.dealer === mySeat && <span className="pk-dealer">D</span>}
          </div>
          <div className={`pk-hole ${state.folded[mySeat] ? 'is-folded' : ''}`}>
            {myCards.map((c, i) => (
              <div key={c.id} className={`pk-hole__card ${bestIds.has(c.id) ? 'is-best' : ''}`} style={{ ['--i' as string]: i }}>
                <PlayingCard card={c} />
              </div>
            ))}
          </div>
          {autopilot && <AutoPilot {...autopilot} />}
        </div>
        {ended && main ? (
          <div key={`r${state.handNo}`} className={`pk-result ${iWon ? 'is-me' : ''}`} role="status">
            <b>
              {title}
              <em>+{num(main.winners.length > 1 ? Math.floor(main.amount / main.winners.length) : main.amount)}</em>
            </b>
            <span>
              {main.hand && <i className="pk-handname">{t(`poker.hand.${main.hand}`)}</i>}
              {payout!.pots.slice(1).map((p, i) => (
                <small key={i}>{t('poker.sidePot', { name: p.winners.map((w) => names[w]).join(', '), n: num(p.amount) })}</small>
              ))}
              {myNet < 0 && <small>{t('poker.lostHand', { n: num(-myNet) })}</small>}
            </span>
          </div>
        ) : (
          <div className="pk-line">
            {state.bets[mySeat] > 0 && (
              <span className="pk-bet">
                <ChipStack amount={state.bets[mySeat]} />
                <b>{num(state.bets[mySeat])}</b>
              </span>
            )}
            {myHandName && (state.board.length > 0 || myHandName === 'pair') && <span className="pk-handname">{t(`poker.hand.${myHandName}`)}</span>}
            {status && <p className={`pk-status ${myTurn && !autopilot?.on ? 'is-on' : ''} ${shout ? 'is-shout' : ''}`}>{status}</p>}
          </div>
        )}
        {canStillAct && (
          <div className={`pk-actions ${myTurn ? '' : 'is-wait'}`}>
            {askAllIn && myTurn ? (
              <div className="pk-ask" role="alertdialog">
                <p>{t('poker.allInAsk', { n: num(state.stacks[mySeat]) })}</p>
                <button className="pkbtn pkbtn--ghost" onClick={() => setAskAllIn(false)}>
                  {t('common.cancel')}
                </button>
                <button className="pkbtn pkbtn--allin" onClick={goAllIn}>
                  All-In
                  <small>{num(state.stacks[mySeat])}</small>
                </button>
              </div>
            ) : raising && myTurn && L.canRaise ? (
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
                  <b className="pk-raise__val">{num(raiseTo)}</b>
                </div>
                <input
                  className="pk-slider"
                  type="range"
                  min={L.minTo}
                  max={L.maxTo}
                  step={step}
                  value={raiseTo}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setRaiseTo(v > L.maxTo - step ? L.maxTo : Math.max(L.minTo, v)); // sona gelince tam All-In
                  }}
                  aria-label={t('poker.raise')}
                  style={{ ['--p' as string]: `${((raiseTo - L.minTo) / Math.max(1, L.maxTo - L.minTo)) * 100}%` }}
                />
                <div className="pk-raise__btns">
                  <button className="pkbtn pkbtn--ghost" onClick={() => setRaising(false)}>
                    {t('common.cancel')}
                  </button>
                  <button className={`pkbtn ${raiseTo >= L.maxTo ? 'pkbtn--allin' : 'pkbtn--raise'}`} onClick={() => onAction(raiseTo >= L.maxTo ? 'allin' : 'raise', raiseTo)}>
                    {raiseTo >= L.maxTo ? `All-In ${num(raiseTo)}` : t('poker.raiseTo', { n: num(raiseTo) })}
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
                  L.toCall < state.stacks[mySeat] && (
                    <button className="pkbtn pkbtn--call" disabled={!myTurn} onClick={() => onAction('call')}>
                      {t('poker.call')}
                      <small>{num(L.toCall)}</small>
                    </button>
                  )
                )}
                {L.canRaise && L.minTo < L.maxTo && (
                  <button className="pkbtn pkbtn--raise" disabled={!myTurn} onClick={() => (setRaiseTo(L.minTo), setRaising(true))}>
                    {L.canCheck ? t('poker.bet') : t('poker.raise')}
                  </button>
                )}
                {(L.canRaise || L.toCall >= state.stacks[mySeat]) && (
                  <button className="pkbtn pkbtn--allin" disabled={!myTurn} onClick={() => setAskAllIn(true)}>
                    All-In
                    <small>{num(state.stacks[mySeat])}</small>
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {state.phase === 'handOver' && !hold && onNextHand && (
          <div className="pk-actions">
            <button className="pkbtn pkbtn--raise pkbtn--wide" onClick={onNextHand}>
              {t('pisti.nextHand')}
            </button>
          </div>
        )}
      </section>

      {state.phase === 'gameOver' && !hold && state.winner !== null && <WinFx win={state.winner === mySeat} />}
      {state.phase === 'gameOver' && !hold && (
        <Modal title={t('pisti.gameOver')}>
          <p className={`result ${state.winner === mySeat ? 'result--win' : 'result--lose'}`}>{state.winner === mySeat && !watching ? <EmojiText text={t('pisti.youWon')} /> : t('pisti.winnerIs', { name: names[state.winner ?? 0] })}</p>
          <table className="scoretable">
            <tbody>
              {names
                .map((n, i) => ({ n, i, v: state.stacks[i] }))
                .sort((a, b) => b.v - a.v)
                .map((r, k) => (
                  <tr key={r.i} className={k === 0 ? 'scoretable__total' : ''}>
                    <td>
                      {r.v > 0 ? `${k + 1}. ` : ''}
                      {r.n}
                    </td>
                    <td>{r.v > 0 ? num(r.v) : <span className="pk-gone">{t('poker.out')}</span>}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {endNote}
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={onExit}>
              {onRestart ? t('common.backToMenu') : t('online.backToLobby')}
            </button>
            {state.winner === mySeat && <ShareMoment info={{ game: 'poker', won: true, headline: t('share.iWon'), detail: num(state.stacks[mySeat]) }} />}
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
          <h4 className="pk-ranks__title">{t('poker.ranksTitle')}</h4>
          <ol className="pk-ranks">
            {RANKS.map((r) => (
              <li key={r.hand}>
                <MiniHand cards={r.cards} k={r.key} />
                <span>
                  <b>{t(`poker.hand.${r.hand}`)}</b>
                  <small>{t(`poker.handDesc.${r.hand}`)}</small>
                </span>
              </li>
            ))}
          </ol>
          <ul className="rules">
            {(t('poker.rules', { returnObjects: true }) as string[]).map((r, i) => (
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

function bestName(cards: Card[]) {
  if (cards.length < 5) {
    // El oncesi: cift var mi
    return cards.length === 2 && cards[0].rank === cards[1].rank ? 'pair' : 'high';
  }
  return bestHand(cards).name;
}

function PSeat({ seat, at, name, bot, state, stack, hand, cards, win, bestIds, lang }: { seat: number; at: string; name: string; bot: boolean; state: PokerState; stack: number; hand: HandName | null; cards: Card[] | null; win: boolean; bestIds: Set<string>; lang: string }) {
  const { t } = useTranslation();
  const active = state.phase === 'betting' && state.turn === seat;
  const act = state.out[seat] ? null : state.folded[seat] ? 'fold' : state.phase === 'betting' ? state.lastAction[seat] : null;
  const out = state.out[seat];
  const n = state.hole[seat]?.length ?? 0;
  return (
    <div className={`pk-seat pk-seat--${at} ${state.folded[seat] ? 'is-folded' : ''} ${out ? 'is-out' : ''} ${win ? 'is-win' : ''} ${cards ? 'is-shown' : ''}`}>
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
          </span>
          <span className="plate__stat pk-stack">
            <span>{out ? t('poker.out') : formatNumber(stack, lang)}</span>
            {bot && <em className="botbadge">{t('common.bot')}</em>}
          </span>
        </span>
        {state.dealer === seat && <span className="pk-dealer">D</span>}
      </div>
      {act && <span className={`pk-act pk-act--${act}`}>{t(`poker.act.${act}`)}</span>}
      {hand && <span className={`pk-act pk-act--hand ${win ? 'is-win' : ''}`}>{t(`poker.hand.${hand}`)}</span>}
      <div className="pk-seat__bet">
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
