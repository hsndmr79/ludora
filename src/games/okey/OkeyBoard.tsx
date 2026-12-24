import type React from 'react';
import { SeatFace } from '../../ui/SeatFace';
import { ShareMoment } from '../../ui/ShareMoment';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useOkeyArrival } from './useOkeyArrival';
import { Modal } from '../../ui/Modal';
import { formatNumber } from '../../ui/format';
import { canShowIndicator, finishKindIf, potMultOf, prevSeat, takeableDiscard, type FinishKind, type OkeyState } from './engine';
import { CanakPot } from './CanakPot';
import { arrangePairs, arrangeRuns, COLS, SLOTS, syncRack, type Rack } from './rack';
import { TileView } from './TileView';
import { useDoubleTap } from './doubleTap';
import './okey.css';
import { BigMoment, useTurnClock, WinFx } from '../../ui/Celebrate';
import { useSpectating } from '../../online/spectating';
import { AutoPilot, type AutoPilotProps } from '../../ui/AutoPilot';
import { TeaGlass } from '../../ui/TeaGlass';
import { DealFx } from '../../ui/DealFx';
import { gamePointFromClient } from '../../ui/gameCoordinates';

import { Emo, EmojiText } from '../../ui/Emoji';
type Pos = 'bottom' | 'right' | 'top' | 'left';
const POS: Pos[] = ['bottom', 'right', 'top', 'left'];
// Her oyuncunun attigi taslar sagindaki koseye gider
const CORNER: Record<number, string> = { 0: 'br', 1: 'tr', 2: 'tl', 3: 'bl' };

interface Drag {
  id: string;
  fromSlot: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  moved: boolean;
}

export interface OkeyBoardProps {
  /** Masanin durumu. Cevrimicide rakip elleri ve deste yer tutucu taslardir (sadece sayilari dogru). */
  state: OkeyState;
  me: number;
  names: string[];
  bots: boolean[];
  deadline?: number | null;
  busy?: boolean;
  onDraw: (from: 'pile' | 'discard') => void;
  onDiscard: (tileId: string) => void;
  onFinish: (tileId: string) => void;
  onShow: () => void;
  onNextHand?: () => void;
  onRestart?: () => void;
  onExit: () => void;
  autopilot?: AutoPilotProps;
  /** Oyun sonu koc notu (bota karsi oyunlarda) */
  endNote?: React.ReactNode;
  leaveText?: string;
}

export function OkeyBoard({ state, me, names, bots, deadline, busy, onDraw, onDiscard, onFinish, onShow, onNextHand, onRestart, onExit, leaveText, autopilot, endNote }: OkeyBoardProps) {
  const watching = useSpectating();
  const { t, i18n } = useTranslation();
  const ME = me;
  const config = state.config;
  const [rack, setRack] = useState<Rack>(() => Array(SLOTS).fill(null));
  const [selected, setSelected] = useState<string | null>(null);
  const tap = useDoubleTap();
  // Desteden / yerden istakaya surukleyerek tas cekme
  const [pull, setPull] = useState<{ from: 'pile' | 'discard'; x: number; y: number; sx: number; sy: number; moved: boolean } | null>(null);
  const pullClick = useRef(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const toastKey = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  /** Ekrandaki konum: ben her zaman alttayim. */
  const disp = (seat: number) => (seat - ME + 4) % 4;
  const canak = config.mode === 'canak';
  const myHand = state.hands[ME];
  const tileById = useMemo(() => new Map(myHand.map((x) => [x.id, x])), [myHand]);

  const say = useCallback((text: string) => setToast({ key: ++toastKey.current, text }), []);
  useOkeyArrival(myHand, state.okey, state.handNo, (n) => say(t(n > 1 ? 'okey.okeyArrived2' : 'okey.okeyArrived')));
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast((x) => (x?.key === toast.key ? null : x)), 2400);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Yeni elde ıstakayi otomatik seriye diz
  useEffect(() => {
    setRack(arrangeRuns(stateRef.current.hands[ME], stateRef.current.okey));
    setSelected(null);
  }, [state.handNo, ME]);

  // Eldeki degisiklikleri ıstakaya yansit
  useEffect(() => {
    setRack((r) => syncRack(r, myHand));
  }, [myHand]);

  // Gosterge gosterildi bildirimi
  const lastEv = useRef(state.lastEvent);
  useEffect(() => {
    const ev = state.lastEvent;
    if (ev && ev !== lastEv.current && ev.type === 'show') say(t('okey.shown', { name: names[ev.seat] }));
    if (ev && ev !== lastEv.current && ev.type === 'discard' && ev.penalty) say(t('canak.penalty', { name: names[ev.seat], n: ev.penalty }));
    lastEv.current = ev;
  }, [state.lastEvent, names, say, t]);

  useEffect(() => {
    if (!deadline) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [deadline]);
  const secondsLeft = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
  useTurnClock(deadline);
  // Buyuk anlar: kisa tam ekran yazi
  const [moment, setMoment] = useState<{ k: number; text: string; tone?: 'gold' | 'red' | 'green' } | null>(null);
  const finishKey = state.result && state.result.winner !== null ? `${state.handNo}:${state.result.kind}` : '';
  useEffect(() => {
    if (!finishKey || !state.result || state.result.kind === 'draw' || state.result.kind === 'normal') return;
    const k = state.result.kind;
    setMoment({ k: Date.now(), text: k === 'okey' ? t('fx.okeyFinish') : k === 'pairs' ? t('fx.pairsFinish') : t('fx.pairsOkeyFinish') });
  }, [finishKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const myTurn = !watching && state.turn === ME && (state.phase === 'draw' || state.phase === 'discard') && !busy;
  const canDraw = myTurn && state.phase === 'draw';
  const canDiscard = myTurn && state.phase === 'discard';
  const leftTop = takeableDiscard(state, ME);
  // Hangi taslar atilinca el biter? (her hamlede bir kez hesaplanir; surukleme sirasinda tekrar hesaplanmaz)
  const finishMap = useMemo(() => {
    const m = new Map<string, FinishKind>();
    if (state.turn === ME && state.phase === 'discard') for (const x of state.hands[ME]) {
      const k = finishKindIf(state, ME, x.id);
      if (k) m.set(x.id, k);
    }
    return m;
  }, [state]);
  const finishKind: FinishKind | null = canDiscard && selected ? (finishMap.get(selected) ?? null) : null;
  const anyFinish = canDiscard && finishMap.size > 0;

  const doDraw = (from: 'pile' | 'discard') => {
    if (!canDraw) return;
    if (from === 'discard' && !leftTop) return;
    onDraw(from);
  };
  const doDiscard = (id: string) => {
    if (!canDiscard) return;
    setSelected(null);
    onDiscard(id);
  };
  const doFinish = (id: string) => {
    if (!canDiscard) return;
    if (!finishKindIf(state, ME, id)) {
      say(t('okey.notComplete'));
      return;
    }
    setSelected(null);
    onFinish(id);
  };

  // ---------- Surukle-birak (pointer) ----------
  const onTileDown = (e: RPointerEvent, id: string, fromSlot: number) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag({ id, fromSlot, ...gamePointFromClient(e.clientX, e.clientY), startX: e.clientX, startY: e.clientY, moved: false });
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 8;
    setDrag({ ...drag, ...gamePointFromClient(e.clientX, e.clientY), moved });
  };
  const onUp = (e: RPointerEvent) => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) {
      // cift dokunus: tasi at
      if (canDiscard && tap(`tile:${d.id}`, () => doDiscard(d.id))) return;
      setSelected((s) => (s === d.id ? null : d.id));
      return;
    }
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-drop]') as HTMLElement | null;
    const drop = el?.dataset.drop;
    if (!drop) return;
    if (drop.startsWith('slot:')) {
      const to = Number(drop.slice(5));
      setRack((r) => {
        const n = r.slice();
        const other = n[to];
        n[to] = d.id;
        n[d.fromSlot] = other ?? null;
        return n;
      });
    } else if (drop === 'discard') doDiscard(d.id);
    else if (drop === 'finish') doFinish(d.id);
  };
  const onSlotTap = (i: number) => {
    if (!selected) return;
    const from = rack.indexOf(selected);
    if (from < 0 || rack[i] !== null) return;
    setRack((r) => {
      const n = r.slice();
      n[i] = selected;
      n[from] = null;
      return n;
    });
    setSelected(null);
  };

  const status = (() => {
    if (state.phase === 'handOver' || state.phase === 'gameOver') return '';
    if (state.turn !== ME || watching) return t('okey.waiting', { name: names[state.turn] }) + (secondsLeft !== null && !bots[state.turn] ? ` · ${secondsLeft}` : '');
    if (state.phase === 'draw') return t('okey.drawHint') + (secondsLeft !== null ? ` · ${secondsLeft} ${t('online.sec')}` : '');
    if (anyFinish) return t('okey.canFinish');
    return selected ? t('okey.discardHint2') : t('okey.discardHint');
  })();

  const result = state.result;
  const ended = state.phase === 'handOver' || state.phase === 'gameOver';
  // Canak kirildiysa sonuc penceresi, kirilma animasyonu gorunsun diye biraz gecikir
  const broke = canak && ended && result && result.winner !== null && result.potWon > 0 ? { seat: result.winner, amount: result.chipDeltas?.[result.winner] ?? result.potWon, key: `h${state.handNo}` } : null;
  const [resultShown, setResultShown] = useState<number | null>(null);
  useEffect(() => {
    if (!ended) return setResultShown(null);
    // Ozel bitiste once buyuk yazi ("Cifte + okey!") gorunur, sonra tablo acilir
    const special = !!result && !['normal', 'draw'].includes(result.kind);
    const id = window.setTimeout(() => setResultShown(state.handNo), broke ? 2300 : special ? 1700 : 0);
    return () => window.clearTimeout(id);
  }, [ended, state.handNo, !!broke]); // eslint-disable-line react-hooks/exhaustive-deps
  const dragTile = drag?.moved ? tileById.get(drag.id) : null;

  const startPull = (e: RPointerEvent, from: 'pile' | 'discard') => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setPull({ from, ...gamePointFromClient(e.clientX, e.clientY), sx: e.clientX, sy: e.clientY, moved: false });
  };
  const movePull = (e: RPointerEvent) => {
    if (!pull) return;
    const moved = pull.moved || Math.hypot(e.clientX - pull.sx, e.clientY - pull.sy) > 8;
    setPull({ ...pull, ...gamePointFromClient(e.clientX, e.clientY), moved });
  };
  const endPull = (e: RPointerEvent) => {
    const p = pull;
    setPull(null);
    if (!p?.moved) return;
    pullClick.current = true; // ardindan gelen "click" dokunus sayilmasin
    window.setTimeout(() => (pullClick.current = false), 400);
    const onRack = document.elementFromPoint(e.clientX, e.clientY)?.closest('.orack');
    if (!onRack) return;
    if (p.from === 'pile') doDraw('pile');
    else doDraw('discard');
  };

  return (
    <div className={`okey okey--duz ${drag?.moved ? 'is-dragging' : ''}`} onPointerMove={(e) => (pull ? movePull(e) : onMove(e))} onPointerUp={(e) => (pull ? endPull(e) : onUp(e))} onPointerCancel={() => (setDrag(null), setPull(null))}>
      <header className="gbar">
        <button className="iconbtn" onClick={() => setConfirmExit(true)} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="gbar__scores">
          <div className="gbar__target">{canak ? t('okey.modeCanak') : t('okey.modeClassic')}</div>
          <div className="gbar__target">{state.config.hands ? t('o101.handOf', { n: state.handNo, total: state.config.hands }) : t('okey.handNo', { n: state.handNo })}</div>
        </div>
        <button className="iconbtn" onClick={() => setShowHelp(true)} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <section className="otable-wrap">
        <div className="otable">
          {/* Rakipler */}
          {[1, 2, 3].map((k) => (ME + k) % 4).map((seat) => (
            <div key={seat} className={`oseat oseat--${POS[disp(seat)]} ${state.turn === seat ? 'is-turn' : ''}`}>
              <div className={`plate ${state.turn === seat ? 'plate--active' : ''}`}>
                <span data-seat={seat} className={`avatar ${state.turn === seat ? 'avatar--turn' : ''}`}><SeatFace name={names[seat]} /></span>
                <span className="plate__meta">
                  <span className="plate__name">
                    {names[seat]} {bots[seat] && <em className="botbadge">{t('common.bot')}</em>}
                  </span>
                  <span className="plate__stat">{canak ? `${formatNumber(state.chips[seat], i18n.language)} ${t('okey.chips')}` : t('okey.pointsN', { n: state.points[seat] })}</span>
                </span>
              </div>
              <div className="oseat__rack" aria-label={t('okey.tilesN', { n: state.hands[seat].length })}>
                {Array.from({ length: Math.min(state.hands[seat].length, 15) }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
            </div>
          ))}

          <div className="ofelt">
            {/* Kose: atilan taslar */}
            {[0, 1, 2, 3].map((seat) => {
              const pile = state.discards[seat];
              const top = pile[pile.length - 1];
              const mine = seat === ME;
              const takeable = seat === prevSeat(ME);
              const active = (mine && canDiscard) || (takeable && canDraw && !!top);
              return (
                <div
                  key={seat}
                  className={`odiscard odiscard--${CORNER[disp(seat)]} ${active ? 'is-active' : ''}`}
                  data-drop={mine ? 'discard' : undefined}
                  onPointerDown={(e) => takeable && canDraw && top && startPull(e, 'discard')}
                  onClick={() => {
                    if (pullClick.current) return;
                    if (takeable && canDraw && top) tap('take', () => doDraw('discard'), () => say(t('okey.dblTake')));
                    else if (mine && selected) doDiscard(selected);
                  }}
                >
                  {/* Alttaki taslar dagnik bir yigin gibi (her biri biraz farkli aci ve kaymayla) */}
                  {pile.slice(-4, -1).map((u) => (
                    <span key={u.id} className="odiscard__under" style={messy(u.id)}>
                      <TileView tile={u} okey={state.okey} />
                    </span>
                  ))}
                  {top ? (
                    <span key={top.id} className="odiscard__top" style={messy(top.id, 0.5)}>
                      <TileView tile={top} okey={state.okey} className={`odrop-${POS[disp(seat)]}`} />
                    </span>
                  ) : (
                    <span className="odiscard__empty">{mine ? t('okey.discardHere') : ''}</span>
                  )}
                  {pile.length > 1 && <span className="odiscard__count">{pile.length}</span>}
                </div>
              );
            })}

            {/* Orta: deste + gosterge (+ canak) */}
            <div className="ocenter" data-drop="finish">
              <span className="ohand">{state.config.hands ? t('o101.handOf', { n: state.handNo, total: state.config.hands }) : t('okey.handNo', { n: state.handNo })}</span>
              <button className={`opile ${canDraw ? 'is-active' : ''}`} onClick={() => !pullClick.current && tap('pile', () => doDraw('pile'), () => say(t('okey.dblDraw')))} onPointerDown={(e) => canDraw && startPull(e, 'pile')} disabled={!canDraw} aria-label={t('okey.pile')}>
                {state.pile.length > 0 && (
                  <>
                    <TileView faceDown okey={state.okey} className="opile__b2" />
                    <TileView faceDown okey={state.okey} className="opile__b1" />
                    <TileView faceDown okey={state.okey} />
                  </>
                )}
                <span className="opile__count">{state.pile.length}</span>
              </button>
              <div className="oindicator">
                <TileView tile={state.indicator} okey={{ color: state.indicator.color, num: -1 }} />
                <span className="oindicator__label">{t('okey.indicator')}</span>
              </div>
              {canak && <CanakPot pot={broke ? result!.potWon : state.pot} mult={broke ? (result!.mult ?? 1) : potMultOf(state)} broke={broke} />}
            </div>
          </div>
        </div>
        {toast && (
          <div key={toast.key} className="ttoast" role="status">
            {toast.text}
          </div>
        )}
      </section>

      {/* Benim alanim */}
      <section className="ome">
        <div className="ome__bar">
          <div className={`plate ${state.turn === ME ? 'plate--active' : ''}`}>
            <span data-seat={ME} className={`avatar ${state.turn === ME ? 'avatar--turn' : ''}`}><SeatFace name={names[ME]} me /></span>
            <span className="plate__meta">
              <span className="plate__name">{names[ME]}</span>
              <span className="plate__stat">{canak ? `${formatNumber(state.chips[ME], i18n.language)} ${t('okey.chips')}` : t('okey.pointsN', { n: state.points[ME] })}</span>
            </span>
          </div>
          {autopilot && <AutoPilot {...autopilot} />}
          <TeaGlass />
          <span className={`ome__status ${state.turn === ME ? 'is-on' : ''}`}>{status}</span>
        </div>
        <div className="orack">
          {rack.map((id, i) => {
            const tile = id ? tileById.get(id) : null;
            const hidden = drag?.moved && drag.id === id;
            return (
              <div key={i} className={`oslot ${i % COLS === 0 ? 'oslot--first' : ''}`} data-drop={`slot:${i}`} onClick={() => !tile && onSlotTap(i)}>
                {tile && !hidden && (
                  <span
                    className={`oslot__tile ${selected === tile.id ? 'is-selected' : ''} ${canDiscard && finishMap.has(tile.id) ? 'is-finish' : ''}`}
                    onPointerDown={(e) => onTileDown(e, tile.id, i)}
                  >
                    <TileView tile={tile} okey={state.okey} />
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="obtns">
          <button className="btn btn--ghost obtn--runs" onClick={() => setRack(arrangeRuns(myHand, state.okey))}>
            {t('okey.arrangeRuns')}
          </button>
          <button className="btn btn--ghost obtn--pairs" onClick={() => setRack(arrangePairs(myHand, state.okey))}>
            {t('okey.arrangePairs')}
          </button>
          {canShowIndicator(state, ME) && (
            <button className="btn btn--gold obtn--act obtn--show" onClick={onShow}>
              {t('okey.show')}
            </button>
          )}
          {canDiscard && selected && (
            <button className={`btn obtn--act ${finishKind ? 'btn--gold' : ''}`} onClick={() => (finishKind ? doFinish(selected) : doDiscard(selected))}>
              {finishKind ? t('okey.finish') : t('okey.discard')}
            </button>
          )}
        </div>
      </section>

      {pull?.moved && (
        <div className="odrag" style={{ transform: `translate(${pull.x}px, ${pull.y}px)` }}>
          {pull.from === 'pile' || !leftTop ? <TileView faceDown okey={state.okey} /> : <TileView tile={leftTop!} okey={state.okey} />}
        </div>
      )}
      {dragTile && (
        <div className="odrag" style={{ transform: `translate(${drag!.x}px, ${drag!.y}px)` }}>
          <TileView tile={dragTile} okey={state.okey} />
        </div>
      )}

      {state.phase !== 'handOver' && state.phase !== 'gameOver' && state.handNo > 0 && <DealFx key={state.handNo} seats={[0, 1, 2, 3]} />}
      {moment && <BigMoment key={moment.k} text={moment.text} tone={moment.tone} />}
      {state.phase === 'gameOver' && state.winner !== null && <WinFx win={state.winner === ME} />}
      {ended && result && resultShown === state.handNo && (
        <Modal title={state.phase === 'gameOver' ? t('okey.gameOver') : t('okey.handOver', { n: state.handNo })}>
          <p className={`result ${result.winner === ME ? 'result--win' : 'result--lose'}`}>
            {result.winner === null ? t('okey.drawHand') : result.winner === ME && !watching ? <EmojiText text={t('okey.youFinished')} /> : t('okey.finishedBy', { name: names[result.winner] })}
          </p>
          {result.kind !== 'draw' && <p className="okind">{t(`okey.kind.${result.kind}`)}</p>}
          {canak && result.renk && <p className="okind okind--renk"><Emo e="🌈" /> {t('canak.renk')}</p>}
          {canak && result.potWon > 0 && <p className="okind okind--pot">{t('canak.broke', { name: names[result.winner!], n: formatNumber(result.chipDeltas?.[result.winner!] ?? result.potWon, i18n.language), m: result.mult ?? 1 })}</p>}
          {canak && result.potWon === 0 && <p className="okind okind--pot">{t('canak.carry', { m: potMultOf(state) })}</p>}
          <table className="scoretable">
            <tbody>
              {names.map((n, i) => (
                <tr key={i}>
                  <td>{n}</td>
                  <td className={result.pointDeltas[i] < 0 ? 'is-minus' : ''}>{result.pointDeltas[i] ? String(result.pointDeltas[i]).replace('-', '−') : '–'}</td>
                  <td>{t('okey.pointsN', { n: state.points[i] })}</td>
                  {canak && (
                    <td className={(result.chipDeltas?.[i] ?? 0) > 0 ? 'is-plus' : (result.chipDeltas?.[i] ?? 0) < 0 ? 'is-minus' : ''}>
                      {result.chipDeltas?.[i] ? `${result.chipDeltas[i] > 0 ? '+' : ''}${formatNumber(result.chipDeltas[i], i18n.language)} · ` : ''}
                      {formatNumber(state.chips[i], i18n.language)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {state.phase === 'gameOver' && state.winner !== null && (
            <p className={`result ${state.winner === ME ? 'result--win' : 'result--lose'}`}>{state.winner === ME && !watching ? <EmojiText text={t('okey.youWonGame')} /> : t('okey.wonGame', { name: names[state.winner] })}</p>
          )}
          {state.phase === 'gameOver' && endNote}
          <div className="modal__actions">
            {state.phase === 'gameOver' ? (
              <>
                <button className="btn btn--ghost" onClick={onExit}>
                  {onRestart ? t('common.backToMenu') : t('online.backToLobby')}
                </button>
                {state.winner === ME && (
                  <ShareMoment info={{ game: 'okey', won: true, headline: t('share.iWon'), detail: result.kind !== 'draw' ? t(`okey.kind.${result.kind}`) : undefined }} />
                )}
                {onRestart && (
                  <button className="btn" onClick={onRestart}>
                    {t('pisti.playAgain')}
                  </button>
                )}
              </>
            ) : (
              onNextHand ? (
                <button className="btn" onClick={onNextHand}>
                  {t('pisti.nextHand')}
                </button>
              ) : (
                <p className="field__hint">{t('online.nextHandSoon', { n: secondsLeft ?? '' })}</p>
              )
            )}
          </div>
        </Modal>
      )}

      {showHelp && (
        <Modal title={canak ? t('okey.rulesTitleCanak') : t('okey.rulesTitle')} onClose={() => setShowHelp(false)}>
          <ul className="rules">
            {(t('okey.rules', { returnObjects: true }) as string[]).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
            {canak &&
              (t('okey.rulesCanak', { returnObjects: true }) as string[]).map((r, i) => (
                <li key={`c${i}`}>{r}</li>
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


/** Yerdeki tasin kendine ozgu (kimligine gore sabit) hafif egikligi ve kaymasi. */
function messy(id: string, k = 1): React.CSSProperties {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const r = ((((h % 17) + 17) % 17) - 8) * k;
  const x = ((((h >> 4) % 7) + 7) % 7) - 3;
  const y = ((((h >> 8) % 7) + 7) % 7) - 3;
  return { transform: `translate(${x * k}px, ${y * k}px) rotate(${r}deg)` };
}
