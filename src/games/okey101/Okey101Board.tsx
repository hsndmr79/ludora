import type React from 'react';
import { SeatFace } from '../../ui/SeatFace';
import { ShareMoment } from '../../ui/ShareMoment';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useOkeyArrival } from '../okey/useOkeyArrival';
import { Modal } from '../../ui/Modal';
import { TileView } from '../okey/TileView';
import { layout, syncRack, type Rack } from '../okey/rack';
import { isJoker, pairsInfo, type Tile } from '../okey/tiles';
import { canAttach, isPair, validateMeld } from './melds';
import { bestPointMelds } from './solver';
import { canSwapOkey, canTakeDiscard, checkOpen, discardPenalty, isAttachable, partnerOf, prevSeat, type Okey101State } from './engine';
import type { BotAction } from './bot';
import { fitMelds } from './fitMelds';
import '../okey/okey.css';
import { useDoubleTap } from '../okey/doubleTap';
import './okey101.css';
import { BigMoment, useTurnClock, WinFx } from '../../ui/Celebrate';
import { useSpectating } from '../../online/spectating';
import { AutoPilot, type AutoPilotProps } from '../../ui/AutoPilot';
import { TeaGlass } from '../../ui/TeaGlass';
import { DealFx } from '../../ui/DealFx';
import { gamePointFromClient } from '../../ui/gameCoordinates';

import { EmojiText } from '../../ui/Emoji';
const COLS = 15;
const SLOTS = COLS * 2;
type Pos = 'bottom' | 'right' | 'top' | 'left';
const POS: Pos[] = ['bottom', 'right', 'top', 'left'];
const CORNER: Record<number, string> = { 0: 'br', 1: 'tr', 2: 'tl', 3: 'bl' };

/** Istakadaki bosluklarla ayrilmis tas gruplari (siraya gore). */
function segments(rack: Rack): string[][] {
  const out: string[][] = [];
  for (let row = 0; row < 2; row++) {
    let cur: string[] = [];
    for (let c = 0; c < COLS; c++) {
      const id = rack[row * COLS + c];
      if (id) cur.push(id);
      else if (cur.length) {
        out.push(cur);
        cur = [];
      }
    }
    if (cur.length) out.push(cur);
  }
  return out;
}

function arrange101(hand: Tile[], s: Okey101State): Rack {
  const r = bestPointMelds(hand, s.okey);
  const used = new Set(r.melds.flat().map((t) => t.id));
  const rest = hand.filter((t) => !used.has(t.id)).sort((a, b) => (a.fake ? 1 : 0) - (b.fake ? 1 : 0) || a.color - b.color || a.num - b.num);
  return layout(r.melds, rest, COLS);
}

function arrangePairs101(hand: Tile[], s: Okey101State): Rack {
  const { groups, singles } = pairsInfo(hand, s.okey);
  const rack: Rack = Array(SLOTS).fill(null);
  let i = 0;
  for (const g of groups) {
    if (i % COLS > COLS - 2) i = Math.ceil(i / COLS) * COLS;
    for (const t of g) rack[i++] = t.id;
    i++;
  }
  for (const t of singles) {
    const k = rack.indexOf(null, i);
    const slot = k >= 0 ? k : rack.indexOf(null);
    rack[slot] = t.id;
  }
  return rack;
}

interface Drag {
  id: string;
  fromSlot: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
  moved: boolean;
}

export interface Okey101BoardProps {
  state: Okey101State;
  me: number;
  names: string[];
  bots: boolean[];
  deadline?: number | null;
  busy?: boolean;
  onAction: (a: BotAction) => void;
  onNextHand?: () => void;
  onRestart?: () => void;
  onExit: () => void;
  autopilot?: AutoPilotProps;
  /** Oyun sonu koc notu (bota karsi oyunlarda) */
  endNote?: React.ReactNode;
  leaveText?: string;
}

export function Okey101Board({ state, me, names, bots, deadline, busy, onAction, onNextHand, onRestart, onExit, leaveText, autopilot, endNote }: Okey101BoardProps) {
  const watching = useSpectating();
  const { t } = useTranslation();
  const ME = me;
  const config = state.config;
  const [rack, setRack] = useState<Rack>(() => Array(SLOTS).fill(null));
  const [selected, setSelected] = useState<string[]>([]);
  const tap = useDoubleTap();
  // Desteden / yerden istakaya surukleyerek tas cekme
  const [pull, setPull] = useState<{ from: 'pile' | 'discard'; x: number; y: number; sx: number; sy: number; moved: boolean } | null>(null);
  const pullClick = useRef(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmPen, setConfirmPen] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const toastKey = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  const disp = (seat: number) => (seat - ME + 4) % 4;
  const myHand = state.hands[ME];
  const tileById = useMemo(() => new Map(myHand.map((x) => [x.id, x])), [myHand]);

  const say = useCallback((text: string) => setToast({ key: ++toastKey.current, text }), []);
  useOkeyArrival(myHand, state.okey, state.handNo, (n) => say(t(n > 1 ? 'okey.okeyArrived2' : 'okey.okeyArrived')));
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast((x) => (x?.key === toast.key ? null : x)), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    setRack(arrange101(stateRef.current.hands[ME], stateRef.current));
    setSelected([]);
  }, [state.handNo, ME]);
  useEffect(() => {
    setRack((r) => syncRack(r, myHand));
    setSelected((sel) => sel.filter((id) => myHand.some((x) => x.id === id)));
  }, [myHand]);

  // Acma / ceza bildirimleri
  const lastEv = useRef(state.lastEvent);
  useEffect(() => {
    const ev = state.lastEvent;
    if (!ev || ev === lastEv.current) return;
    lastEv.current = ev;
    if (ev.type === 'open') {
      const pts = state.table.filter((m) => m.owner === ev.seat).reduce((n, m) => n + (validateMeld(m.tiles, state.okey)?.points ?? 0), 0);
      say(state.opened[ev.seat] === 'pairs' ? t('o101.openedPairs', { name: names[ev.seat] }) : t('o101.opened', { name: names[ev.seat], n: pts }));
    } else if (ev.penalty) {
      say(ev.type === 'swap' ? t('o101.swapPenalty', { name: names[ev.seat] }) : t('o101.penaltyMsg', { name: names[ev.seat] }));
    }
  }, [state, names, say, t]);

  useEffect(() => {
    if (!deadline) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [deadline]);
  const secondsLeft = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
  useTurnClock(deadline);
  // Buyuk anlar: kisa tam ekran yazi
  const [moment, setMoment] = useState<{ k: number; text: string; tone?: 'gold' | 'red' | 'green' } | null>(null);
  const finishKey = state.result && state.result.winner !== null ? `${state.handNo}` : '';
  useEffect(() => {
    const r = state.result;
    if (!finishKey || !r) return;
    const text = r.elden ? t('fx.elden') : r.okeyFinish ? t('fx.okeyFinish') : r.pairsFinish ? t('fx.pairsFinish') : null;
    if (text) setMoment({ k: Date.now(), text });
  }, [finishKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const myTurn = !watching && state.turn === ME && (state.phase === 'draw' || state.phase === 'play') && !busy;
  const canDraw = myTurn && state.phase === 'draw';
  const inPlay = myTurn && state.phase === 'play';
  const opened = state.opened[ME];
  const assist = config.assist !== false;

  // Istakadaki perler (acma onizlemesi)
  const segs = useMemo(() => segments(rack), [rack]);
  // Istaka eli takip eder ama bir an icin elden cikmis bir tasi tutabilir (cekme/atma sonrasi): o taslari atla
  const tilesOf = useCallback((g: string[]) => g.map((id) => tileById.get(id)).filter((x): x is NonNullable<typeof x> => !!x), [tileById]);
  const meldSegs = useMemo(() => segs.filter((g) => g.length >= 3 && tilesOf(g).length === g.length && validateMeld(tilesOf(g), state.okey)), [segs, tilesOf, state.okey]);
  const pairSegs = useMemo(() => segs.filter((g) => g.length === 2 && tilesOf(g).length === 2 && isPair(tileById.get(g[0])!, tileById.get(g[1])!, state.okey)), [segs, tilesOf, tileById, state.okey]);
  const rackPoints = useMemo(() => meldSegs.reduce((n, g) => n + (validateMeld(tilesOf(g), state.okey)?.points ?? 0), 0), [meldSegs, tilesOf, state.okey]);
  const openMelds = inPlay && !opened ? checkOpen(state, ME, meldSegs, 'melds') : null;
  const openPairs = inPlay && !opened ? checkOpen(state, ME, pairSegs, 'pairs') : null;

  const selTiles = selected.map((id) => tileById.get(id)).filter(Boolean) as Tile[];
  const one = selTiles.length === 1 ? selTiles[0] : null;
  const canLaySelected =
    inPlay &&
    !!opened &&
    selTiles.length >= 2 &&
    selTiles.length < myHand.length &&
    (opened === 'pairs' ? selTiles.length === 2 && isPair(selTiles[0], selTiles[1], state.okey) : !!validateMeld(orderedSelection(), state.okey));
  function orderedSelection(): Tile[] {
    return rack.filter((id) => id && selected.includes(id)).map((id) => tileById.get(id!)).filter(Boolean) as Tile[];
  }
  const attachTargets = useMemo(() => {
    const set = new Set<number>();
    if (!inPlay || !opened || !one) return set;
    for (const m of state.table) {
      if (m.kind !== 'pair' && canAttach(m.tiles, one, state.okey) && myHand.length > 1) set.add(m.id);
      if (canSwapOkey(state, ME, one.id, m.id)) set.add(m.id);
    }
    return set;
  }, [inPlay, opened, one, state, myHand.length]);
  const penaltyIfDiscard = one && inPlay ? discardPenalty(state, ME, one.id) : 0;

  // Acmis oyuncu: istakada dizdigi perler (ciftle acan: ciftler) tek dokunusla masaya
  const laySegs = useMemo(() => {
    if (!inPlay || !opened) return [];
    const list = opened === 'pairs' ? pairSegs : meldSegs;
    const out: string[][] = [];
    let used = 0;
    for (const g of list) {
      if (used + g.length >= myHand.length) break; // atacak bir tas kalmali
      out.push(g);
      used += g.length;
    }
    return out;
  }, [inPlay, opened, pairSegs, meldSegs, myHand.length]);

  // Yardimli masa: yerdeki perlere islenebilen taslar (atilirsa ceza) ve elde acilabilecek per
  const attachable = useMemo(() => {
    const set = new Set<string>();
    if (!assist || !state.table.some((m) => m.kind !== 'pair')) return set;
    for (const x of myHand) if (!isJoker(x, state.okey) && isAttachable(state, x)) set.add(x.id);
    return set;
  }, [assist, state, myHand]);
  const meldable = useMemo(() => {
    const set = new Set<string>();
    if (!assist || !opened || !inPlay || state.mustUse) return set;
    const groups = opened === 'pairs' ? pairsInfo(myHand, state.okey).groups.filter((g) => g.length === 2) : bestPointMelds(myHand, state.okey).melds;
    let used = 0;
    for (const g of groups) {
      if (used + g.length >= myHand.length) break;
      used += g.length;
      for (const x of g) set.add(x.id);
    }
    return set;
  }, [assist, opened, inPlay, myHand, state.okey, state.mustUse]);
  const warn = !assist || !inPlay || state.mustUse ? null : meldable.size ? t(opened === 'pairs' ? 'o101.warnPairs' : 'o101.warnMelds') : attachable.size ? t('o101.warnAttach', { n: attachable.size }) : null;

  const err = (key: string) => say(t(`o101.err.${key}`));

  const doOpen = (kind: 'melds' | 'pairs') => {
    const groups = kind === 'melds' ? meldSegs : pairSegs;
    const c = checkOpen(state, ME, groups, kind);
    if (!c.ok) return err(c.error ?? 'invalidMeld');
    setSelected([]);
    onAction({ type: 'open', groups, kind });
  };
  const doLayRack = () => {
    if (!laySegs.length) return;
    setSelected([]);
    onAction({ type: 'layMany', groups: laySegs });
  };
  const doLay = () => {
    try {
      onAction({ type: 'lay', ids: orderedSelection().map((x) => x.id) });
      setSelected([]);
    } catch {
      err('invalidMeld');
    }
  };
  const tapMeld = (meldId: number) => {
    if (!one || !attachTargets.has(meldId)) return;
    if (canSwapOkey(state, ME, one.id, meldId)) onAction({ type: 'swap', tileId: one.id, meldId });
    else onAction({ type: 'attach', tileId: one.id, meldId });
    setSelected([]);
  };
  const doDiscard = (id: string, force = false) => {
    if (!inPlay) return;
    if (state.mustUse) return err('mustUse');
    // Yardimli masa: cezali atista once sor
    if (assist && !force && discardPenalty(state, ME, id) > 0) return setConfirmPen(id);
    setConfirmPen(null);
    setSelected([]);
    onAction({ type: 'discard', tileId: id });
  };

  // Surukle-birak (istaka ici + atma)
  const onTileDown = (e: RPointerEvent, id: string, fromSlot: number) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag({ id, fromSlot, ...gamePointFromClient(e.clientX, e.clientY), sx: e.clientX, sy: e.clientY, moved: false });
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8;
    setDrag({ ...drag, ...gamePointFromClient(e.clientX, e.clientY), moved });
  };
  const onUp = (e: RPointerEvent) => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) {
      // cift dokunus: tasi at (ceza getirecekse atmaz, uyarir)
      if (inPlay && tap(`tile:${d.id}`, () => {
        if (state.mustUse) return err('mustUse');
        if (assist && discardPenalty(state, ME, d.id) > 0) return say(t('o101.dblPenalty'));
        doDiscard(d.id);
      })) return;
      setSelected((s) => (s.includes(d.id) ? s.filter((x) => x !== d.id) : [...s, d.id]));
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
    else if (drop.startsWith('meld:')) {
      const mId = Number(drop.slice(5));
      const tile = tileById.get(d.id);
      if (tile && inPlay && opened) {
        if (canSwapOkey(state, ME, tile.id, mId)) onAction({ type: 'swap', tileId: tile.id, meldId: mId });
        else if (myHand.length > 1 && state.table.find((m) => m.id === mId && m.kind !== 'pair' && canAttach(m.tiles, tile, state.okey))) onAction({ type: 'attach', tileId: tile.id, meldId: mId });
        else err('cannotAttach');
      }
    }
  };
  const onSlotTap = (i: number) => {
    if (selected.length !== 1) return;
    const from = rack.indexOf(selected[0]);
    if (from < 0 || rack[i] !== null) return;
    setRack((r) => {
      const n = r.slice();
      n[i] = selected[0];
      n[from] = null;
      return n;
    });
    setSelected([]);
  };

  const status = (() => {
    if (state.phase === 'handOver' || state.phase === 'gameOver') return '';
    if (state.turn !== ME || watching) return t('okey.waiting', { name: names[state.turn] }) + (secondsLeft !== null && !bots[state.turn] ? ` · ${secondsLeft}` : '');
    if (state.phase === 'draw') return t('o101.drawHint') + (secondsLeft !== null ? ` · ${secondsLeft} ${t('online.sec')}` : '');
    if (state.mustUse) return t('o101.mustUseHint');
    if (!opened) return assist ? t('o101.openHint', { n: rackPoints }) : t('o101.openHintPlain');
    return t('o101.playHint');
  })();

  const result = state.result;
  const ended = state.phase === 'handOver' || state.phase === 'gameOver';
  // Ozel bitiste once buyuk yazi ("Elden bitti!") gorunur, sonra tablo acilir
  const [resultShown, setResultShown] = useState<number | null>(null);
  useEffect(() => {
    if (!ended) return setResultShown(null);
    const special = !!result && result.winner !== null && (result.elden || result.okeyFinish || result.pairsFinish);
    const id = window.setTimeout(() => setResultShown(state.handNo), special ? 1700 : 0);
    return () => window.clearTimeout(id);
  }, [ended, state.handNo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Yerdeki perler: tas boyu, butun perler panoya sigacak en buyuk deger
  const midRef = useRef<HTMLDivElement>(null);
  const [mid, setMid] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = midRef.current;
    if (!el) return;
    const measure = () => setMid((m) => (m.w === el.clientWidth && m.h === el.clientHeight ? m : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fit = useMemo(() => {
    if (!mid.w || !mid.h) return null;
    const pairs = state.table.filter((m) => m.kind === 'pair').length;
    return fitMelds(mid.w, mid.h, state.table.filter((m) => m.kind !== 'pair').map((m) => m.tiles.length), pairs);
  }, [mid, state.table]);
  const dragTile = drag?.moved ? tileById.get(drag.id) : null;
  const teamOf = (seat: number) => (config.teams ? (seat % 2 === ME % 2 ? 'mate' : 'rival') : undefined);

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
    if (p.from === 'pile') canDraw && onAction({ type: 'draw' });
    else canTakeDiscard(state, ME) && onAction({ type: 'take' });
  };

  return (
    <div className={`okey okey--duz o101 ${drag?.moved ? 'is-dragging' : ''}`} onPointerMove={(e) => (pull ? movePull(e) : onMove(e))} onPointerUp={(e) => (pull ? endPull(e) : onUp(e))} onPointerCancel={() => (setDrag(null), setPull(null))}>
      <header className="gbar">
        <button className="iconbtn" onClick={() => setConfirmExit(true)} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="gbar__scores">
          <div className="gbar__target">101 {config.teams ? `· ${t('home.teams')}` : ''}</div>
          <div className="gbar__target">{t('o101.handOf', { n: state.handNo, total: config.hands })}</div>
        </div>
        <button className="iconbtn" onClick={() => setShowHelp(true)} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <section className="otable-wrap">
        <div className="otable">
          {[1, 2, 3].map((k) => (ME + k) % 4).map((seat) => (
            <div key={seat} className={`oseat oseat--${POS[disp(seat)]} ${state.turn === seat ? 'is-turn' : ''}`}>
              <div className={`plate ${state.turn === seat ? 'plate--active' : ''} ${teamOf(seat) ? `plate--${teamOf(seat)}` : ''}`}>
                <span data-seat={seat} className={`avatar ${state.turn === seat ? 'avatar--turn' : ''}`}><SeatFace name={names[seat]} /></span>
                <span className="plate__meta">
                  <span className="plate__name">
                    {names[seat]} {bots[seat] && <em className="botbadge">{t('common.bot')}</em>}
                  </span>
                  <span className="plate__stat">
                    {t('o101.score', { n: state.scores[seat] })}
                    {state.opened[seat] && <b className="o101-open"> ✓</b>}
                  </span>
                </span>
              </div>
              <div className="oseat__rack">
                {Array.from({ length: Math.min(state.hands[seat].length, 22) }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
            </div>
          ))}

          <div className="ofelt o101-felt">
            {[0, 1, 2, 3].map((seat) => {
              const pile = state.discards[seat];
              const top = pile[pile.length - 1];
              const mine = seat === ME;
              const takeable = seat === prevSeat(ME);
              const active = (mine && inPlay && !state.mustUse) || (takeable && canTakeDiscard(state, ME));
              return (
                <div
                  key={seat}
                  className={`odiscard odiscard--${CORNER[disp(seat)]} ${active ? 'is-active' : ''}`}
                  data-drop={mine ? 'discard' : undefined}
                  onPointerDown={(e) => takeable && canTakeDiscard(state, ME) && startPull(e, 'discard')}
                  onClick={() => {
                    if (pullClick.current) return;
                    if (takeable && canTakeDiscard(state, ME)) tap('take', () => onAction({ type: 'take' }), () => say(t('okey.dblTake')));
                    else if (mine && one) doDiscard(one.id);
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

            <div className="o101-mid" ref={midRef} style={fit ? ({ '--mtw': `${fit.tile}px`, '--ccol': `${fit.pairWidth}px` } as React.CSSProperties) : undefined}>
            <div className="o101-top">
              {/* Masa kurallari rozetleri (Gemini ornegi) */}
              <div className="o101-badges" aria-hidden="true">
                <span className="o101-badges__extra">{config.teams ? t('home.teams') : t('home.solo')}</span>
                <span className="o101-badges__extra">{assist ? t('home.assistOn') : t('home.assistOff')}</span>
                <span title={t('o101.handOf', { n: state.handNo, total: config.hands })}>
                  <bdi dir="ltr">
                    {state.handNo}/{config.hands}
                  </bdi>
                </span>
              </div>
              <div className="oindicator">
                <TileView tile={state.indicator} okey={{ color: state.indicator.color, num: -1 }} />
                <span className="oindicator__label">{t('okey.indicator')}</span>
              </div>
              <button className={`opile ${canDraw ? 'is-active' : ''}`} onClick={() => !pullClick.current && canDraw && tap('pile', () => onAction({ type: 'draw' }), () => say(t('okey.dblDraw')))} onPointerDown={(e) => canDraw && startPull(e, 'pile')} disabled={!canDraw}>
                {state.pile.length > 0 && <TileView faceDown okey={state.okey} />}
                <span className="opile__count">{state.pile.length}</span>
              </button>
            </div>

            {(
              [
                { cls: 'seri', list: state.table.filter((m) => m.kind !== 'pair') },
                // Ciftler sagdaki panoda tek sutun acilir (sahibi renk cizgisiyle belli)
                { cls: 'cift', list: state.table.filter((m) => m.kind === 'pair') },
              ] as const
            ).map((z) => (
              <div key={z.cls} className={`o101-zone o101-zone--${z.cls} ${z.list.length ? 'has-melds' : ''}`}>
                {z.cls === 'seri' && state.table.length === 0 && <span className="o101-melds__empty">{t('o101.noMelds')}</span>}
                {z.list.map((m) => (
                  <div
                    key={m.id}
                    className={`o101-meld o101-meld--s${disp(m.owner)} ${assist && attachTargets.has(m.id) ? 'is-target' : ''}`}
                    data-drop={`meld:${m.id}`}
                    onClick={() => tapMeld(m.id)}
                    style={{ ['--mx' as string]: m.tiles.length }}
                  >
                    {m.tiles.map((tile) => (
                      <TileView key={tile.id} tile={tile} okey={state.okey} />
                    ))}
                  </div>
                ))}
              </div>
            ))}
            </div>
          </div>
        </div>
        {toast && (
          <div key={toast.key} className="ttoast" role="status">
            {toast.text}
          </div>
        )}
      </section>

      <section className="ome">
        <div className="ome__bar">
          <div className={`plate ${state.turn === ME ? 'plate--active' : ''}`}>
            <span data-seat={ME} className={`avatar ${state.turn === ME ? 'avatar--turn' : ''}`}><SeatFace name={names[ME]} me /></span>
            <span className="plate__meta">
              <span className="plate__name">{names[ME]}</span>
              <span className="plate__stat">
                {t('o101.score', { n: state.scores[ME] })}
                {opened && <b className="o101-open"> ✓</b>}
              </span>
            </span>
          </div>
          {inPlay && !opened && <span className={`o101-pts ${rackPoints >= 101 ? 'is-ok' : ''}`} title={t('o101.openHint', { n: rackPoints })}>{rackPoints}</span>}
          {autopilot && <AutoPilot {...autopilot} />}
          <TeaGlass />
          <span className={`ome__status ${state.turn === ME ? 'is-on' : ''} ${warn ? `o101-warn ${attachable.size && !meldable.size ? 'is-attach' : ''}` : ''}`} role={warn ? 'status' : undefined}>
            {warn ?? status}
          </span>
        </div>
        <div className="obtns">
          <button className="btn btn--ghost obtn--runs" onClick={() => setRack(arrange101(myHand, state))}>
            {t('okey.arrangeRuns')}
          </button>
          <button className="btn btn--ghost obtn--pairs" onClick={() => setRack(arrangePairs101(myHand, state))}>
            {t('okey.arrangePairs')}
          </button>
          {inPlay && !opened && openMelds?.ok && (
            <button className={`btn obtn--act ${openMelds.ok ? 'btn--gold' : 'btn--ghost'}`} onClick={() => doOpen('melds')}>
              {assist ? t('o101.open', { n: rackPoints }) : t('o101.openPlain')}
            </button>
          )}
          {inPlay && !opened && openPairs?.ok && pairSegs.length >= 5 && (
            <button className={`btn obtn--act ${openPairs.ok ? 'btn--gold' : 'btn--ghost'}`} onClick={() => doOpen('pairs')}>
              {t('o101.openPairs', { n: pairSegs.length })}
            </button>
          )}
          {laySegs.length > 0 && !canLaySelected && (
            <button className="btn btn--gold obtn--act o101-layrack" onClick={doLayRack}>
              {t(opened === 'pairs' ? 'o101.layRackPairs' : 'o101.layRack', { n: laySegs.length })}
            </button>
          )}
          {canLaySelected && (
            <button className="btn btn--gold obtn--act" onClick={doLay}>
              {t('o101.lay')}
            </button>
          )}
          {inPlay && state.mustUse && !state.laidThisTurn && (
            <button className="btn obtn--act" onClick={() => onAction({ type: 'return' })}>
              {t('o101.return')}
            </button>
          )}
          {inPlay && one && !state.mustUse && (
            <button className={`btn obtn--act ${assist && penaltyIfDiscard ? 'btn--danger' : ''}`} onClick={() => doDiscard(one.id)}>
              {myHand.length === 1 ? t('okey.finish') : assist && penaltyIfDiscard ? t('o101.discardPenalty') : t('okey.discard')}
            </button>
          )}
        </div>
        <div className="orack o101-rack">
          {rack.map((id, i) => {
            const tile = id ? tileById.get(id) : null;
            const hidden = drag?.moved && drag.id === id;
            return (
              <div key={i} className="oslot" data-drop={`slot:${i}`} onClick={() => !tile && onSlotTap(i)}>
                {tile && !hidden && (
                  <span
                    className={`oslot__tile ${selected.includes(tile.id) ? 'is-selected' : ''} ${state.mustUse === tile.id ? 'is-must' : ''} ${state.mustUse === tile.id ? '' : attachable.has(tile.id) ? 'is-attach' : meldable.has(tile.id) ? 'is-meldable' : ''}`}
                    onPointerDown={(e) => onTileDown(e, tile.id, i)}
                  >
                    <TileView tile={tile} okey={state.okey} />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {pull?.moved && (
        <div className="odrag" style={{ transform: `translate(${pull.x}px, ${pull.y}px)` }}>
          {pull.from === 'pile' || !state.discards[prevSeat(ME)][state.discards[prevSeat(ME)].length - 1] ? <TileView faceDown okey={state.okey} /> : <TileView tile={state.discards[prevSeat(ME)][state.discards[prevSeat(ME)].length - 1]!} okey={state.okey} />}
        </div>
      )}
      {dragTile && (
        <div className="odrag" style={{ transform: `translate(${drag!.x}px, ${drag!.y}px)` }}>
          <TileView tile={dragTile} okey={state.okey} />
        </div>
      )}

      {state.phase !== 'handOver' && state.phase !== 'gameOver' && state.handNo > 0 && <DealFx key={state.handNo} seats={[0, 1, 2, 3]} />}
      {moment && <BigMoment key={moment.k} text={moment.text} tone={moment.tone} />}
      {state.phase === 'gameOver' && state.winner !== null && <WinFx win={config.teams ? state.winner % 2 === ME % 2 : state.winner === ME} />}
      {ended && result && resultShown === state.handNo && (
        <Modal title={state.phase === 'gameOver' ? t('okey.gameOver') : t('okey.handOver', { n: state.handNo })}>
          <p className={`result ${result.winner === ME || (config.teams && result.winner === partnerOf(ME)) ? 'result--win' : 'result--lose'}`}>
            {result.winner === null ? t('o101.pileOut') : result.winner === ME && !watching ? <EmojiText text={t('okey.youFinished')} /> : t('okey.finishedBy', { name: names[result.winner] })}
          </p>
          {result.winner !== null && (
            <p className="okind">
              {[result.elden && t('o101.elden'), result.pairsFinish && t('o101.pairsFinish'), result.okeyFinish && t('o101.okeyFinish')].filter(Boolean).join(' · ') || t('o101.normalFinish')}
            </p>
          )}
          <table className="scoretable">
            <thead>
              <tr>
                <th />
                <th>{t('o101.thisHand')}</th>
                <th>{t('o101.penalty')}</th>
                <th>{t('o101.total')}</th>
              </tr>
            </thead>
            <tbody>
              {names.map((n, i) => (
                <tr key={i}>
                  <td>{n}</td>
                  <td>{result.deltas[i]}</td>
                  <td>{result.penalties[i] || '–'}</td>
                  <td>{state.scores[i]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {state.phase === 'gameOver' && state.winner !== null && (
            <p className={`result ${(config.teams ? state.winner % 2 === ME % 2 : state.winner === ME) ? 'result--win' : 'result--lose'}`}>
              {watching && config.teams
                ? t('pisti.winnerIs', { name: names.filter((_, i) => i % 2 === state.winner! % 2).join(' & ') })
                : config.teams
                ? state.winner % 2 === ME % 2
                  ? <EmojiText text={t('o101.teamWon')} />
                  : t('o101.teamLost')
                : state.winner === ME && !watching
                  ? <EmojiText text={t('okey.youWonGame')} />
                  : t('okey.wonGame', { name: names[state.winner] })}
            </p>
          )}
          {state.phase === 'gameOver' && endNote}
          <div className="modal__actions">
            {state.phase === 'gameOver' ? (
              <>
                <button className="btn btn--ghost" onClick={onExit}>
                  {onRestart ? t('common.backToMenu') : t('online.backToLobby')}
                </button>
                {state.winner !== null && (config.teams ? state.winner % 2 === ME % 2 : state.winner === ME) && (
                  <ShareMoment info={{ game: 'okey101', won: true, headline: t('share.iWon') }} />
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
        <Modal title={t('o101.rulesTitle')} onClose={() => setShowHelp(false)}>
          <ul className="rules">
            {(t('o101.rules', { returnObjects: true }) as string[]).map((r, i) => (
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

      {confirmPen && (
        <Modal title={t('o101.penTitle')} onClose={() => setConfirmPen(null)}>
          <p>{t(tileById.get(confirmPen) && isJoker(tileById.get(confirmPen)!, state.okey) ? 'o101.penOkey' : 'o101.penAttach')}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setConfirmPen(null)}>
              {t('common.cancel')}
            </button>
            <button className="btn btn--danger" onClick={() => doDiscard(confirmPen, true)}>
              {t('o101.penConfirm')}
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
