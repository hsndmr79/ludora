// Tavla tahtasi (bota karsi ve cevrimici ortak). Oyuncu her zaman kendi evini sag altta,
// kendi pullarini krem renkte gorur (ikinci oyuncu icin tahta ters cevrilir).
import type React from 'react';
import { SeatFace } from '../../ui/SeatFace';
import { ShareMoment } from '../../ui/ShareMoment';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../../ui/Modal';
import { legalMoves, pipCount, type Move, type Player, type TavlaState } from './engine';
import './tavla.css';
import { useDoubleTap } from '../okey/doubleTap';
import { BigMoment, useTurnClock, WinFx } from '../../ui/Celebrate';
import { useSpectating } from '../../online/spectating';
import { AutoPilot, type AutoPilotProps } from '../../ui/AutoPilot';
import { TeaGlass } from '../../ui/TeaGlass';

import { EmojiText } from '../../ui/Emoji';
const W = 1000;
const H = 620;
const L0 = 24;
const BAR_L = 440;
const BAR_R = 480;
const R0 = 896;
const TOP = 24;
const BOT = 596;
const PW = (BAR_L - L0) / 6;
const R = 26;
/** Ust uste dizilen pullar arasi (5 pul ortaya degmesin). */
const STEP = 2 * R - 1;
const TRI = 250;
const TRAY_X = 948;

function pointX(i: number): number {
  if (i <= 5) return R0 - (i + 0.5) * PW;
  if (i <= 11) return BAR_L - (i - 6 + 0.5) * PW;
  if (i <= 17) return L0 + (i - 12 + 0.5) * PW;
  return BAR_R + (i - 18 + 0.5) * PW;
}
const isTop = (i: number) => i >= 12;

type Loc = number | 'bar' | 'off';

/** d: ekrandaki taraf (0 = ben, 1 = rakip); di: ekrandaki hane indeksi. */
function checkerXY(loc: Loc, k: number, d: 0 | 1, di: number): [number, number] {
  if (loc === 'bar') {
    const kk = Math.min(k, 3);
    return d === 0 ? [(BAR_L + BAR_R) / 2, H / 2 + 50 + kk * 26] : [(BAR_L + BAR_R) / 2, H / 2 - 50 - kk * 26];
  }
  if (loc === 'off') return d === 0 ? [TRAY_X, BOT - 12 - k * 15] : [TRAY_X, TOP + 12 + k * 15];
  const kk = Math.min(k, 4);
  const x = pointX(di);
  return isTop(di) ? [x, TOP + R + 2 + kk * STEP] : [x, BOT - R - 2 - kk * STEP];
}

type Assign = Map<string, string[]>;

function locCounts(s: TavlaState, p: Player): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = 0; i < 24; i++) {
    const c = p === 0 ? Math.max(0, s.board[i]) : Math.max(0, -s.board[i]);
    if (c) m.set(String(i), c);
  }
  if (s.bar[p]) m.set('bar', s.bar[p]);
  if (s.off[p]) m.set('off', s.off[p]);
  return m;
}

function reconcile(prev: Assign | null, s: TavlaState): Assign {
  const next: Assign = new Map();
  for (const p of [0, 1] as Player[]) {
    const counts = locCounts(s, p);
    if (!prev) {
      let n = 0;
      for (const [loc, c] of counts) next.set(`${p}:${loc}`, Array.from({ length: c }, () => `${p}-${n++}`));
      continue;
    }
    const pool: string[] = [];
    const keys = new Set<string>();
    for (const k of prev.keys()) if (k.startsWith(`${p}:`)) keys.add(k.slice(2));
    for (const k of counts.keys()) keys.add(k);
    for (const loc of keys) {
      const ids = (prev.get(`${p}:${loc}`) ?? []).slice();
      const want = counts.get(loc) ?? 0;
      while (ids.length > want) pool.push(ids.pop()!);
      next.set(`${p}:${loc}`, ids);
    }
    for (const loc of keys) {
      const ids = next.get(`${p}:${loc}`)!;
      const want = counts.get(loc) ?? 0;
      while (ids.length < want) ids.push(pool.pop() ?? `${p}-x${Math.random()}`);
    }
  }
  return next;
}

function useLandscape() {
  const get = () => typeof window !== 'undefined'
    && (document.documentElement.classList.contains('game-landscape-fallback') || window.innerWidth > window.innerHeight);
  const [land, setLand] = useState(get);
  useEffect(() => {
    const on = () => setLand(get());
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    window.addEventListener('ludora:gameorientationchange', on);
    window.screen.orientation?.addEventListener('change', on);
    on();
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
      window.removeEventListener('ludora:gameorientationchange', on);
      window.screen.orientation?.removeEventListener('change', on);
    };
  }, []);
  return land;
}

export interface TavlaBoardProps {
  state: TavlaState;
  me: Player;
  names: [string, string];
  bots: [boolean, boolean];
  onRoll: () => void;
  onMove: (m: Move) => void;
  onUndo?: () => void;
  canUndo?: boolean;
  onNextGame?: () => void;
  onRestart?: () => void;
  onExit: () => void;
  autopilot?: AutoPilotProps;
  /** Oyun sonu koc notu (bota karsi oyunlarda) */
  endNote?: React.ReactNode;
  leaveText?: string;
  deadline?: number | null;
  busy?: boolean;
}

export function TavlaBoard({ state, me, names, bots, onRoll, onMove, onUndo, canUndo, onNextGame, onRestart, onExit, leaveText, deadline, busy, autopilot, endNote }: TavlaBoardProps) {
  const watching = useSpectating();
  const { t } = useTranslation();
  const land = useLandscape();
  const opp: Player = me === 0 ? 1 : 0;
  const [selected, setSelected] = useState<Loc | null>(null);
  const tap = useDoubleTap();
  // Surukle-birak: pulu tutup gidecegi haneye birak
  const svgRef = useRef<SVGSVGElement>(null);
  const [pdrag, setPdrag] = useState<{ from: Loc; id: string; x: number; y: number; sx: number; sy: number; moved: boolean } | null>(null);
  const dragClick = useRef(false);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [hideHint, setHideHint] = useState(false);
  const [rollKey, setRollKey] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const toastKey = useRef(0);
  const assignRef = useRef<{ game: number; a: Assign } | null>(null);

  const vi = useCallback((i: number) => (me === 0 ? i : 23 - i), [me]);
  const side = (p: Player): 0 | 1 => (p === me ? 0 : 1);

  const assign = useMemo(() => {
    const prev = assignRef.current && assignRef.current.game === state.gameNo ? assignRef.current.a : null;
    const a = reconcile(prev, state);
    assignRef.current = { game: state.gameNo, a };
    return a;
  }, [state]);

  useEffect(() => {
    const id = window.setTimeout(() => setHideHint(true), 5000);
    return () => window.clearTimeout(id);
  }, []);

  const say = useCallback((text: string) => setToast({ key: ++toastKey.current, text }), []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast((x) => (x?.key === toast.key ? null : x)), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Acilis zari
  useEffect(() => {
    if (!state.opening || watching) return;
    const mine = state.opening[me];
    const theirs = state.opening[opp];
    say(t('tavla.openingVs', { me: mine, opp: theirs, oppName: names[opp], who: names[state.turn] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.gameNo]);

  // Zar animasyonu ve "hamle yok" uyarisi
  // Zar sadece gercekten yeni atis olunca atilir (sunucudan ayni durumun yeni kopyasi gelince degil)
  const rollId = `${state.gameNo}:${state.rollNo ?? state.rolled.join('-') + ':' + state.turn}`;
  // Ilk acilista (acilis zari dahil) mevcut zar da masada gorunsun
  const lastRolled = useRef('');
  // Masadaki zarlar yeni zar atilana kadar sabit durur (sira degisince de kaybolmaz)
  const [shownDice, setShownDice] = useState<{ v: [number, number]; dark: boolean; fromTop: boolean } | null>(null);
  useEffect(() => {
    if (rollId !== lastRolled.current && state.rolled.length === 2) {
      setShownDice({ v: [state.rolled[0], state.rolled[1]], dark: state.turn === opp, fromTop: state.turn === opp });
      setRollKey((k) => k + 1);
    } else if (rollId !== lastRolled.current && state.rolled.length) setRollKey((k) => k + 1);
    lastRolled.current = rollId;
  }, [rollId, state.rolled.length]);
  const lastPassed = useRef(state.passed);
  useEffect(() => {
    if (state.passed !== null && state.passed !== lastPassed.current) say(state.passed === me && !watching ? t('tavla.youPass') : t('tavla.oppPass', { name: names[state.passed] }));
    lastPassed.current = state.passed;
  }, [state.passed, me, watching, names, say, t]);

  useEffect(() => {
    setSelected(null);
  }, [state]);

  useEffect(() => {
    if (!deadline) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [deadline]);
  const secondsLeft = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
  useTurnClock(deadline);
  // Buyuk anlar: kisa tam ekran yazi
  const [moment, setMoment] = useState<{ k: number; text: string; tone?: 'gold' | 'red' | 'green' } | null>(null);
  // "MARS!" yazisi bitene kadar sonuc penceresi bekler (ust uste binmesin)
  const [holdEnd, setHoldEnd] = useState(false);
  const prevPhase = useRef(state.phase);
  useLayoutEffect(() => {
    const was = prevPhase.current;
    prevPhase.current = state.phase;
    if (was === 'rolling' && state.phase === 'moving' && state.rolled[0] === 6 && state.rolled[1] === 6) setMoment({ k: Date.now(), text: t('fx.duses'), tone: 'green' });
    if (was !== state.phase && (state.phase === 'gameOver' || state.phase === 'matchOver') && state.lastResult?.mars) {
      setMoment({ k: Date.now(), text: t('fx.mars'), tone: 'red' });
      setHoldEnd(true);
    }
  }, [state.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!holdEnd) return;
    const id = window.setTimeout(() => setHoldEnd(false), 1700);
    return () => window.clearTimeout(id);
  }, [holdEnd]);
  // Buyuk yazi bitince kalksin (tahtadaki bilgi satiri geri gelsin)
  useEffect(() => {
    if (!moment) return;
    const id = window.setTimeout(() => setMoment(null), 1600);
    return () => window.clearTimeout(id);
  }, [moment]);

  const myTurn = !watching && state.turn === me && state.phase === 'moving' && !busy;
  const legal = useMemo(() => (state.turn === me && state.phase === 'moving' ? legalMoves(state) : []), [state, me]);
  const sources = useMemo(() => new Set(legal.map((m) => String(m.from))), [legal]);
  const targets = useMemo(() => (selected === null ? [] : legal.filter((m) => m.from === selected)), [legal, selected]);

  const toSvg = (cx: number, cy: number): [number, number] => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return [0, 0];
    const pt = svg.createSVGPoint();
    pt.x = cx;
    pt.y = cy;
    const r = pt.matrixTransform(m.inverse());
    return [r.x, r.y];
  };
  const startDrag = (e: React.PointerEvent, from: Loc, id: string) => {
    if (!myTurn) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const [x, y] = toSvg(e.clientX, e.clientY);
    setPdrag({ from, id, x, y, sx: e.clientX, sy: e.clientY, moved: false });
  };
  const moveDrag = (e: React.PointerEvent) => {
    if (!pdrag) return;
    const moved = pdrag.moved || Math.hypot(e.clientX - pdrag.sx, e.clientY - pdrag.sy) > 8;
    const [x, y] = toSvg(e.clientX, e.clientY);
    if (moved && !pdrag.moved) setSelected(pdrag.from); // gidebilecegi haneler parlasin
    setPdrag({ ...pdrag, x, y, moved });
  };
  const endDrag = (e: React.PointerEvent) => {
    const d = pdrag;
    setPdrag(null);
    if (!d?.moved) return;
    dragClick.current = true;
    window.setTimeout(() => (dragClick.current = false), 400);
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-loc]') as Element | null;
    const raw = el?.getAttribute('data-loc');
    const to: Loc | null = raw == null ? null : raw === 'bar' || raw === 'off' ? raw : Number(raw);
    const m = to === null ? null : legal.find((x) => String(x.from) === String(d.from) && String(x.to) === String(to));
    if (m) {
      setSelected(null);
      onMove(m);
    }
  };

  const tapLoc = (loc: Loc) => {
    if (!myTurn || dragClick.current) return;
    if (selected !== null) {
      const m = targets.find((x) => x.to === loc);
      if (m) {
        setSelected(null);
        onMove(m);
        return;
      }
    }
    if (loc !== 'off' && sources.has(String(loc))) {
      // cift dokunus: o puldan buyuk zarla oyna (once disari toplama)
      const auto = () => {
        const opts = legal.filter((m) => String(m.from) === String(loc));
        const best = opts.find((m) => m.to === 'off') ?? [...opts].sort((a, b) => b.die - a.die)[0];
        if (best) {
          setSelected(null);
          onMove(best);
        }
      };
      if (tap(`pt:${String(loc)}`, auto)) return;
      setSelected(selected === loc ? null : loc);
      return;
    }
    setSelected(null);
  };

  const map = useCallback((x: number, y: number): [number, number] => (land ? [x, y] : [H - y, x]), [land]);
  const vbW = land ? W : H;
  const vbH = land ? H : W;

  const pips = [pipCount(state, me), pipCount(state, opp)];
  const usedDice = state.rolled.length === 2 && state.rolled[0] === state.rolled[1] ? 4 - state.dice.length : null;
  const diceView = useMemo(() => {
    if (!state.rolled.length) return [] as { v: number; used: boolean }[];
    const [a, b] = state.rolled;
    if (a === b) return Array.from({ length: 4 }, (_, i) => ({ v: a, used: usedDice !== null && i < usedDice }));
    const remaining = state.dice.slice();
    return [a, b].map((v) => {
      const i = remaining.indexOf(v);
      if (i >= 0) {
        remaining.splice(i, 1);
        return { v, used: false };
      }
      return { v, used: true };
    });
  }, [state.rolled, state.dice, usedDice]);

  const result = state.lastResult;
  const showEnd = (state.phase === 'gameOver' || state.phase === 'matchOver') && !holdEnd && result;
  const triPts = (di: number) => {
    const x = pointX(di);
    return isTop(di) ? `${x - PW / 2 + 2},${TOP} ${x + PW / 2 - 2},${TOP} ${x},${TOP + TRI}` : `${x - PW / 2 + 2},${BOT} ${x + PW / 2 - 2},${BOT} ${x},${BOT - TRI}`;
  };

  const myRoll = !watching && state.turn === me && state.phase === 'rolling';
  const status = autopilot?.on
    ? t('autopilot.playing')
    : watching
      ? state.phase === 'rolling' || state.phase === 'moving'
        ? t('tavla.oppPlaying', { name: names[state.turn] })
        : ''
    : myRoll
      ? `${t('fx.yourTurn')} ${t('tavla.roll')}`
      : state.turn === me && state.phase === 'moving'
        ? selected === null
          ? t('tavla.pickShort')
          : t('tavla.pickTarget')
        : state.turn === opp && (state.phase === 'rolling' || state.phase === 'moving')
          ? t('tavla.oppPlaying', { name: names[opp] })
          : '';
  // Hedef hanede pulun konacagi yer
  const landingXY = (to: number): [number, number] => {
    const mine = state.board[to] * (me === 0 ? 1 : -1);
    return checkerXY(to, Math.min(Math.max(mine, 0), 4), 0, vi(to));
  };

  return (
    <div className={`tavla ${land ? 'tavla--land' : 'tavla--port'}`}>
      <header className="gbar">
        <button className="iconbtn" onClick={() => setConfirmExit(true)} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="gbar__target">{t('tavla.matchTo', { n: state.config.matchLength })}</div>
        <button className="iconbtn" onClick={() => setShowHelp(true)} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <div className={`tplate tplate--opp ${state.turn === opp ? 'tplate--active' : ''}`}>
        <span data-seat={opp} className={`avatar avatar--dark ${state.turn === opp ? 'avatar--turn' : ''}`}><SeatFace name={names[opp]} /></span>
        <b className="tplate__score">{state.score[opp]}</b>
        <span className="tplate__name">
          {names[opp]} {bots[opp] && <em className="botbadge">{t('common.bot')}</em>}
        </span>
        <span className="tplate__pip">
          <small>{t('tavla.pip')}</small> <b>{pips[1]}</b>
        </span>
        <span className="tchip tchip--dark" aria-hidden="true" />
      </div>

      <section className="tboard-wrap">
        {rollKey > 0 && shownDice && (
          <ThrownDice
            key={rollKey}
            values={shownDice.v}
            fromTop={shownDice.fromTop}
            dark={shownDice.dark}
            land={land}
            ratio={vbW / vbH}
            used={state.phase === 'moving' && state.rolled.length === 2 ? diceUsedPair(diceView) : [false, false]}
            old={state.phase === 'rolling' && state.passed === null}
            left={shownDice.v[0] === shownDice.v[1] && state.phase === 'moving' && state.rolled.length === 2 ? state.dice.length : 0}
          />
        )}
        <svg ref={svgRef} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={() => setPdrag(null)} className={`tboard ${pdrag?.moved ? 'is-dragging' : ''}`} viewBox={`0 0 ${vbW} ${vbH}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={t('games.tavla.name')}>
          <defs>
            <linearGradient id="tv-wood" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" style={{ stopColor: 'var(--wood-1, #9a6136)' }} />
              <stop offset="0.5" style={{ stopColor: 'var(--wood-2, #6e3c1c)' }} />
              <stop offset="1" style={{ stopColor: 'var(--wood-3, #4c2811)' }} />
            </linearGradient>
            <linearGradient id="tv-pearl" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.35" stopColor="#e6f0ff" />
              <stop offset="0.65" stopColor="#f6e9ff" />
              <stop offset="1" stopColor="#d9e6ee" />
            </linearGradient>
            <linearGradient id="tv-field" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: 'var(--tv-1, #173f31)' }} />
              <stop offset="0.5" style={{ stopColor: 'var(--tv-2, #1d4d3c)' }} />
              <stop offset="1" style={{ stopColor: 'var(--tv-3, #143628)' }} />
            </linearGradient>
            <linearGradient id="tv-light" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: 'var(--tv-tri-1, #f4ead3)' }} />
              <stop offset="1" style={{ stopColor: 'var(--tv-tri-2, #d6c194)' }} />
            </linearGradient>
            <linearGradient id="tv-dark" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#a3352a" />
              <stop offset="1" stopColor="#6a1d14" />
            </linearGradient>
            <radialGradient id="tv-c0" cx="0.38" cy="0.32" r="0.75">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.6" stopColor="#efe4cf" />
              <stop offset="1" stopColor="#c9b48a" />
            </radialGradient>
            <radialGradient id="tv-c1" cx="0.38" cy="0.32" r="0.75">
              <stop offset="0" stopColor="#5a5a5a" />
              <stop offset="0.6" stopColor="#1e1e1e" />
              <stop offset="1" stopColor="#050505" />
            </radialGradient>
            {/* Hazir doku resimleri (canli SVG filtresi yok: telefon GPU'su icin hafif) */}
            <pattern id="tv-grain" patternUnits="userSpaceOnUse" width="600" height="300">
              <image href="/tex/grain.webp" width="600" height="300" />
            </pattern>
            {/* Gemini dokulari: ceviz cerceve, akcaagac oyun alani */}
            <pattern id="tv-walnut" patternUnits="userSpaceOnUse" width="320" height="320">
              <image href="/tex/walnut.webp" width="320" height="320" preserveAspectRatio="none" />
            </pattern>
            <pattern id="tv-maple" patternUnits="userSpaceOnUse" width="420" height="420">
              <image href="/tex/maple.webp" width="420" height="420" preserveAspectRatio="none" />
            </pattern>
            <pattern id="tv-suede" patternUnits="userSpaceOnUse" width="180" height="180">
              <image href="/tex/noise.webp" width="180" height="180" />
            </pattern>
          </defs>

          <g transform={land ? undefined : `translate(${H} 0) rotate(90)`}>
            <rect x="0" y="0" width={W} height={H} rx="22" fill="url(#tv-wood)" />
            <rect x="0" y="0" width={W} height={H} rx="22" fill="url(#tv-walnut)" pointerEvents="none" />
            <rect x="6" y="6" width={W - 12} height={H - 12} rx="18" fill="none" stroke="#e2b85a" strokeOpacity="0.9" strokeWidth="3" />
            <rect x={L0} y={TOP} width={BAR_L - L0} height={BOT - TOP} rx="6" fill="url(#tv-field)" />
            <rect x={BAR_R} y={TOP} width={R0 - BAR_R} height={BOT - TOP} rx="6" fill="url(#tv-field)" />
            <rect x={L0} y={TOP} width={BAR_L - L0} height={BOT - TOP} rx="6" fill="url(#tv-suede)" pointerEvents="none" />
            <rect x={BAR_R} y={TOP} width={R0 - BAR_R} height={BOT - TOP} rx="6" fill="url(#tv-suede)" pointerEvents="none" />
            {/* Varsayilan masada akcaagac alan (magaza masasi secilince gizlenir) */}
            <rect className="tv-maple" x={L0} y={TOP} width={BAR_L - L0} height={BOT - TOP} rx="6" fill="url(#tv-maple)" pointerEvents="none" />
            <rect className="tv-maple" x={BAR_R} y={TOP} width={R0 - BAR_R} height={BOT - TOP} rx="6" fill="url(#tv-maple)" pointerEvents="none" />
            <rect x={BAR_L} y={TOP - 8} width={BAR_R - BAR_L} height={BOT - TOP + 16} fill="url(#tv-walnut)" />
            <SedefInlay />
            <rect x={BAR_L + 4} y={TOP - 8} width={BAR_R - BAR_L - 8} height={BOT - TOP + 16} fill="none" stroke="#3a2010" strokeWidth="2" />
            <rect x="906" y={TOP} width="84" height={(BOT - TOP) / 2 - 6} rx="8" fill="#3a2717" />
            <rect x="906" y={H / 2 + 6} width="84" height={(BOT - TOP) / 2 - 6} rx="8" fill="#3a2717" />
            {Array.from({ length: 24 }, (_, di) => (
              <polygon key={di} points={triPts(di)} fill={di % 2 ? 'url(#tv-dark)' : 'url(#tv-light)'} stroke="#e2b85a" strokeOpacity="0.55" strokeWidth="1.5" />
            ))}
            {targets.map((m, idx) =>
              m.to === 'off' ? (
                <rect key={idx} className="tv-target" x="906" y={H / 2 + 6} width="84" height={(BOT - TOP) / 2 - 6} rx="8" />
              ) : (
                <g key={idx} className="tv-target">
                  <polygon points={triPts(vi(m.to))} />
                  <circle cx={landingXY(m.to)[0]} cy={landingXY(m.to)[1]} r={R + 5} />
                </g>
              ),
            )}
            {Array.from({ length: 24 }, (_, di) => (
              <rect
                key={di}
                x={pointX(di) - PW / 2}
                y={isTop(di) ? TOP : BOT - TRI - 30}
                width={PW}
                height={TRI + 30}
                fill="transparent"
                onClick={() => tapLoc(vi(di))}
                data-loc={vi(di)}
                className="tv-hit"
              />
            ))}
            <rect x={BAR_L} y={TOP} width={BAR_R - BAR_L} height={BOT - TOP} fill="transparent" onClick={() => tapLoc('bar')} data-loc="bar" className="tv-hit" />
            <rect x="906" y={H / 2} width="84" height={BOT - H / 2} fill="transparent" onClick={() => tapLoc('off')} data-loc="off" className="tv-hit" />
          </g>

          {([0, 1] as Player[]).map((p) =>
            [...assign.entries()]
              .filter(([k]) => k.startsWith(`${p}:`))
              .flatMap(([k, ids]) => {
                const locStr = k.slice(2);
                const loc: Loc = locStr === 'bar' || locStr === 'off' ? locStr : Number(locStr);
                const d = side(p);
                return ids.map((id, idx) => {
                  const [x0, y0] = checkerXY(loc, idx, d, typeof loc === 'number' ? vi(loc) : 0);
                  const dragging = pdrag?.moved && pdrag.id === id;
                  const [x, y] = dragging ? [pdrag!.x, pdrag!.y] : map(x0, y0);
                  const flat = loc === 'off' ? (land ? 'scale(1, 0.24)' : 'scale(0.24, 1)') : '';
                  const isSrc = p === me && myTurn && !autopilot?.on && sources.has(String(loc)) && idx === ids.length - 1;
                  const isSel = p === me && selected !== null && String(selected) === String(loc) && idx === ids.length - 1;
                  return (
                    <g
                      key={id}
                      className={`tv-checker ${dragging ? 'is-drag' : ''}`}
                      data-loc={p === me ? String(loc) : undefined}
                      style={{ transform: `translate(${x}px, ${y}px) ${dragging ? 'scale(1.15)' : flat}`, pointerEvents: p === me && !dragging ? 'auto' : 'none' }}
                      onPointerDown={(e) => isSrc && startDrag(e, loc, id)}
                      onClick={() => p === me && tapLoc(loc)}
                    >
                      <circle r={R + 1} cy="5" fill="#000" opacity="0.4" />
                      <circle r={R} cy="2.6" fill={d === 0 ? '#9c8558' : '#000'} />
                      <circle r={R} fill={`url(#tv-c${d})`} />
                      {/* Gemini mermer pul */}
                      <image href={d === 0 ? '/tex/checker-white.webp' : '/tex/checker-dark.webp'} x={-R} y={-R} width={R * 2} height={R * 2} />
                      {(isSrc || isSel) && <circle r={R + 4} fill="none" className={isSel ? 'tv-ring tv-ring--sel' : 'tv-ring tv-pulse'} />}
                    </g>
                  );
                });
              }),
          )}

          {([0, 1] as Player[]).flatMap((p) =>
            [...assign.entries()]
              .filter(([k, ids]) => k.startsWith(`${p}:`) && ids.length > 5 && !k.endsWith('off') && !k.endsWith('bar'))
              .map(([k, ids]) => {
                const loc = Number(k.slice(2));
                const [x, y] = map(...checkerXY(loc, 4, side(p), vi(loc)));
                return (
                  <text key={k} x={x} y={y + 9} textAnchor="middle" className={`tv-count tv-count--${side(p)}`}>
                    {ids.length}
                  </text>
                );
              }),
          )}
        </svg>

        {!land && !hideHint && (
          <button className="trotate" onClick={() => setHideHint(true)} role="status">
            <span className="trotate__icon" aria-hidden="true">
              📱↻
            </span>
            {t('tavla.rotateHint')}
          </button>
        )}

        {/* Bilgi satiri: tahtanin sol yarisinda, iki sira hane arasindaki bosluk (pullari ve zarlari ortmez) */}
        <div className="tinfo" style={{ ['--ar' as string]: vbW / vbH }}>
          {toast ? (
            <span key={toast.key} className="tinfo__text tinfo__text--news" role="status">
              {toast.text}
            </span>
          ) : (
            status && !moment && <span className={`tinfo__text ${myRoll && !autopilot?.on ? 'tinfo__text--turn' : ''}`}>{status}</span>
          )}
        </div>
      </section>

      <div className={`tplate tplate--me ${state.turn === me ? 'tplate--active' : ''}`}>
        <span data-seat={me} className={`avatar ${state.turn === me ? 'avatar--turn' : ''}`}><SeatFace name={names[me]} me /></span>
        <b className="tplate__score">{state.score[me]}</b>
        <span className="tplate__name">{names[me]}</span>
        <TeaGlass />
        <span className="tplate__pip">
          <small>{t('tavla.pip')}</small> <b>{pips[0]}</b>
        </span>
        <span className="tchip tchip--light" aria-hidden="true" />
      </div>

      {autopilot && <AutoPilot {...autopilot} />}
      {myRoll && (
        <button className="tbtn-dice" onClick={onRoll} disabled={busy} aria-label={t('tavla.roll')}>
          <span className="tbtn-dice__ico" aria-hidden="true">
            <Die value={5} used={false} dark={false} />
          </span>
          <span className="tbtn-dice__txt">{t('tavla.roll')}</span>
        </button>
      )}
      {myTurn && onUndo && (
        <button className="btn btn--ghost tbtn-undo" onClick={onUndo} disabled={!canUndo}>
          {t('tavla.undo')}
        </button>
      )}

      {moment && <BigMoment key={moment.k} text={moment.text} tone={moment.tone} />}
      {state.phase === 'matchOver' && state.matchWinner != null && <WinFx win={state.matchWinner === me} />}
      {showEnd && (
        <Modal title={state.phase === 'matchOver' ? t('tavla.matchOver') : t('tavla.gameOver', { n: state.gameNo })}>
          <p className={`result ${result!.winner === me ? 'result--win' : 'result--lose'}`}>
            {result!.winner === me && !watching ? t('tavla.youWonGame') : t('tavla.wonGameBy', { name: names[result!.winner] })}
            {result!.mars && <span className="mars"> · {t('tavla.mars')}</span>}
          </p>
          <p className="tend-score">
            +{result!.points} · {names[me]} {state.score[me]} – {state.score[opp]} {names[opp]}
          </p>
          {state.phase === 'matchOver' && (
            <p className={`result ${state.matchWinner === me ? 'result--win' : 'result--lose'}`}>{state.matchWinner === me && !watching ? <EmojiText text={t('tavla.youWonMatch')} /> : t('tavla.wonMatchBy', { name: names[state.matchWinner ?? opp] })}</p>
          )}
          {state.phase === 'matchOver' && endNote}
          <div className="modal__actions">
            {state.phase === 'matchOver' ? (
              <>
                <button className="btn btn--ghost" onClick={onExit}>
                  {onRestart ? t('common.backToMenu') : t('online.backToLobby')}
                </button>
                {state.matchWinner === me && (
                  <ShareMoment
                    info={{ game: 'tavla', won: true, headline: result!.mars ? t('fx.mars') : t('share.iWon'), detail: `${state.score[me]} – ${state.score[opp]}` }}
                  />
                )}
                {onRestart && (
                  <button className="btn" onClick={onRestart}>
                    {t('pisti.playAgain')}
                  </button>
                )}
              </>
            ) : onNextGame ? (
              <button className="btn" onClick={onNextGame}>
                {t('tavla.nextGame')}
              </button>
            ) : (
              <p className="field__hint">{t('online.nextHandSoon', { n: secondsLeft ?? '' })}</p>
            )}
          </div>
        </Modal>
      )}

      {showHelp && (
        <Modal title={t('tavla.rulesTitle')} onClose={() => setShowHelp(false)}>
          <ul className="rules">
            {(t('tavla.rules', { returnObjects: true }) as string[]).map((r, i) => (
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

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function Die({ value, used, dark }: { value: number; used: boolean; dark: boolean }) {
  return (
    <span className={`tdie ${used ? 'tdie--used' : ''} ${dark ? 'tdie--dark' : ''}`} aria-label={String(value)}>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={PIPS[value].includes(i) ? 'on' : ''} />
      ))}
    </span>
  );
}

/**
 * Atilan zarlar tahtanin ustunde: atan oyuncunun tarafindan firlar, kenara carpip seker, donerek
 * rastgele bir acida durur (havadayken yuzleri degisir), sonra solar. Sadece CSS donusumu: telefon icin hafif.
 */
function ThrownDice({ values, fromTop, dark, land, ratio, used, old, left }: { values: [number, number]; fromTop: boolean; dark: boolean; land: boolean; ratio: number; used: [boolean, boolean]; old: boolean; left: number }) {
  const [faces, setFaces] = useState<[number, number]>(() => [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]);
  // Zarlar tahtanin sag yarisinin ortasina (iki sira hane arasindaki bosluga) duser ve orada kalir
  const spots = useMemo(
    () =>
      [0, 1].map((i) => {
        const along = 63 + i * 12 + Math.random() * 3; // sag yari boyunca
        const across = 50 + (Math.random() * 2 - 1) + (i ? 1 : -1);
        return {
          x: land ? along : across,
          y: land ? across : along,
          r: Math.round(Math.random() * 50 - 25),
          spin: (Math.random() < 0.5 ? -1 : 1) * (540 + Math.round(Math.random() * 360)),
        };
      }),
    [land],
  );
  useEffect(() => {
    const flick = window.setInterval(() => setFaces([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]), 70);
    const stop = window.setTimeout(() => {
      window.clearInterval(flick);
      setFaces(values);
    }, 620);
    return () => {
      window.clearInterval(flick);
      window.clearTimeout(stop);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`tthrow ${old ? 'is-old' : ''}`} aria-hidden="true" style={{ ['--ar' as string]: ratio }}>
      {spots.map((sp, i) => (
        <span
          key={i}
          className={`tthrow__die ${fromTop ? 'is-top' : ''} ${used[i] ? 'is-used' : ''}`}
          style={{
            left: `${sp.x}%`,
            top: `${sp.y}%`,
            animationDelay: `${i * 60}ms`,
            ['--r' as string]: `${sp.r}deg`,
            ['--spin' as string]: `${sp.spin}deg`,
          }}
        >
          <Die value={faces[i]} used={false} dark={dark} />
        </span>
      ))}
      {/* Cift zarda kac hamle kaldi */}
      {left > 0 && <span className="tthrow__x2" style={{ left: `${spots[1].x + (land ? 7 : 0)}%`, top: `${spots[1].y + (land ? 0 : 7)}%` }}>×{left}</span>}
    </div>
  );
}

/** Zar kullanimi (masadaki iki zar icin): ciftte her zar iki hamle sayilir. */
function diceUsedPair(view: { v: number; used: boolean }[]): [boolean, boolean] {
  if (view.length === 4) return [view[0].used && view[1].used, view[2].used && view[3].used];
  return [view[0]?.used ?? false, view[1]?.used ?? false];
}

/** Sedef kakma (magazadaki "Sedef tavla" temasi): cercevede ve ortadaki cubukta sedef desenler. */
function SedefInlay() {
  const diamond = (x: number, y: number, w: number, h: number, k: string) => <path key={k} d={`M${x} ${y - h} L${x + w} ${y} L${x} ${y + h} L${x - w} ${y} Z`} />;
  const star = (cx: number, cy: number, r: number) => (
    <g transform={`translate(${cx} ${cy})`}>
      <path d={Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8; const rr = i % 2 ? r * 0.45 : r; return `${i ? 'L' : 'M'}${(Math.cos(a) * rr).toFixed(1)} ${(Math.sin(a) * rr).toFixed(1)}`; }).join(' ') + 'Z'} />
      <circle r={r * 0.22} fill="#5a2f14" />
    </g>
  );
  return (
    <g className="tv-inlay" fill="url(#tv-pearl)" stroke="#3a1d0b" strokeWidth="0.8" pointerEvents="none">
      {Array.from({ length: 20 }, (_, i) => diamond(40 + i * 21.5, 12, 7, 5, `t${i}`))}
      {Array.from({ length: 20 }, (_, i) => diamond(40 + i * 21.5, 608, 7, 5, `b${i}`))}
      {Array.from({ length: 12 }, (_, i) => diamond(460, 60 + i * 46, 9, 14, `m${i}`))}
      {star(948, 110, 30)}
      {star(948, 510, 30)}
      {star(460, 310, 16)}
    </g>
  );
}
