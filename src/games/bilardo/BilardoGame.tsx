// Bilardo (8 top) - bota karsi. Fizik physics.ts, kurallar rules.ts, bot bot.ts; masa Canvas ile cizilir.
// Akis: nisan (parmak/fare + ince ayar) -> guc cubugunu cek-birak -> sabit adimli fizik -> kurallar -> sira.
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng } from '../cards';
import { DT, H, moving, R, step, strike, W, type ShotEvents, type World } from './physics';
import { groupOf, HEAD_X, newMatch, placeCue, resolveShot, targets, validCuePlacement, type Group, type PoolState } from './rules';
import { choosePlacement, chooseShot, type BotLevel } from './bot';
import { applyWorld, castAim, drawAim, drawBall, drawCue, drawShadow, drawTable, makeView, pocketReady, toWorld, type View } from './render';
import { Modal } from '../../ui/Modal';
import { SeatFace } from '../../ui/SeatFace';
import { WinFx } from '../../ui/Celebrate';
import { useSpectating } from '../../online/spectating';
import { personaName } from '../../ui/BotTalk';
import { play, playPool } from '../../ui/sfx';
import { useBugSnapshot } from '../../debug/bugs';
import { useTurnClock } from '../../ui/Celebrate';
import type { BilardoAction, BilardoServerState } from '../../server/bilardoAdapter';
import './bilardo.css';
import { GIcon } from '../../ui/GIcon';
import { Emo } from '../../ui/Emoji';
import { localGamePoint } from '../../ui/gameCoordinates';

export interface BilardoConfig {
  level: BotLevel;
}
export const DEFAULT_BILARDO: BilardoConfig = { level: 'normal' };

/** Cevrimici: durum sunucudan gelir, atis sunucuya gider; rakibin atisi ekranda ayni fizikle canlanir. */
export interface BilardoOnline {
  pub: BilardoServerState;
  me: 0 | 1;
  names: [string, string];
  bots: [boolean, boolean];
  deadline?: number | null;
  send: (a: BilardoAction) => Promise<boolean>;
}

const stripShot = (p: BilardoServerState): PoolState => {
  const { shot: _s, config: _c, ...rest } = p;
  return rest;
};

interface Anim {
  before: PoolState;
  world: World;
  ev: ShotEvents;
  acc: number;
  last: number;
  seenPocket: number;
  seenHits: number;
  /** Cevrimici atis sirasi (sunucunun shot.seq'i) */
  seq?: number;
}
interface Toast {
  k: number;
  text: string;
  /** Ikinci satir: simdi ne olacak */
  sub?: string;
  tone?: 'red' | 'gold';
  ms: number;
}
interface Sink {
  n: number;
  x: number;
  y: number;
  px: number;
  py: number;
  t0: number;
}

/** Elde topta beyaz icin uygun ilk yer (acis cizgisi gerisi ya da ortaya yakin). */
function defaultSpot(s: PoolState) {
  const xs = s.isBreak ? [HEAD_X - 2, HEAD_X - 12, HEAD_X - 24] : [HEAD_X, W / 2, HEAD_X - 20, (W * 3) / 4];
  for (const x of xs) for (const dy of [0, 12, -12, 24, -24, 40, -40]) if (validCuePlacement(s, x, H / 2 + dy)) return { x, y: H / 2 + dy };
  for (let k = 0; k < 400; k++) {
    const x = R + Math.random() * (s.isBreak ? HEAD_X - 2 * R : W - 2 * R);
    const y = R + Math.random() * (H - 2 * R);
    if (validCuePlacement(s, x, y)) return { x, y };
  }
  return { x: HEAD_X - 2, y: H / 2 };
}

/** Cubuk bundan az cekilip birakilirsa vurus olmaz */
const MIN_PULL = 0.05;

/** Ipucu balonunun durabilecegi yerler (masanin orani) */
const HINT_SPOTS = [
  [0.5, 0.82],
  [0.5, 0.2],
  [0.3, 0.82],
  [0.7, 0.82],
  [0.3, 0.2],
  [0.7, 0.2],
] as const;

const cueOf = (w: World) => w.balls.find((b) => b.n === 0)!;
const POCKET_CENTERS = [
  { x: -1.6, y: -1.6 },
  { x: W / 2, y: -2.6 },
  { x: W + 1.6, y: -1.6 },
  { x: -1.6, y: H + 1.6 },
  { x: W / 2, y: H + 2.6 },
  { x: W + 1.6, y: H + 1.6 },
];
const nearestPocket = (x: number, y: number) => POCKET_CENTERS.reduce((a, p) => ((p.x - x) ** 2 + (p.y - y) ** 2 < (a.x - x) ** 2 + (a.y - y) ** 2 ? p : a));

export default function BilardoGame({ config = DEFAULT_BILARDO, onExit, online }: { config?: BilardoConfig; onExit: () => void; online?: BilardoOnline }) {
  const watching = useSpectating();
  const { t } = useTranslation();
  const ME: 0 | 1 = online?.me ?? 0;
  const BOT: 0 | 1 = ME === 0 ? 1 : 0;
  const [level, setLevel] = useState<BotLevel>(config.level);
  const [game, setGame] = useState<PoolState>(() => (online ? stripShot(online.pub) : newMatch(cryptoRng, ME)));
  const gameRef = useRef(game);
  gameRef.current = game;
  useBugSnapshot(() => ({ game: 'bilardo', mode: online ? 'online' : 'bot', state: { ...game, world: { balls: game.world.balls.map((b) => [b.n, Math.round(b.x), Math.round(b.y), b.inPlay]) } } }));
  const botNames = useMemo(() => [t('pisti.you'), personaName(1)], [t]);
  const names = online ? online.names : botNames;
  useTurnClock(online?.deadline ?? null);
  const pubRef = useRef(online?.pub);
  pubRef.current = online?.pub;
  /** Ekrana islenmis son sunucu atisi */
  const appliedSeq = useRef(online?.pub.shot?.seq ?? 0);

  const [shooting, setShooting] = useState(false);
  const [power, setPower] = useState(0);
  const [pulling, setPulling] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  /** Ipucu balonu: bu sirada masaya dokunulduysa kapanir; genel ipucu yalnizca ilk iki sirada cikar */
  const [touched, setTouched] = useState(-1);
  const taught = useRef(new Set<number>());
  const [showHelp, setShowHelp] = useState(false);
  const [confirm, setConfirm] = useState<'exit' | 'restart' | null>(null);

  const wrap = useRef<HTMLDivElement>(null);
  const fitBox = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<View | null>(null);
  const anim = useRef<Anim | null>(null);
  const sinks = useRef<Sink[]>([]);
  const dirs = useRef(new Map<number, number>());
  const aim = useRef(0); // radyan (dunya)
  const powerRef = useRef(0);
  const botAim = useRef<{ power: number; active: boolean }>({ power: 0, active: false });
  const drag = useRef<{ mode: 'aim' | 'cue'; x: number; y: number; ok: boolean } | null>(null);
  const raf = useRef(0);

  const say = useCallback((text: string, o: Partial<Omit<Toast, 'k' | 'text'>> = {}) => setToast({ k: Date.now(), text, ms: 2600, ...o }), []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast((x) => (x?.k === toast.k ? null : x)), toast.ms);
    return () => window.clearTimeout(id);
  }, [toast]);

  const myTurn = !watching && game.phase === 'aim' && game.turn === ME && !shooting;
  const myTurnRef = useRef(myTurn);
  myTurnRef.current = myTurn;

  // ---------------- Cizim ----------------
  const draw = useCallback(() => {
    const v = viewRef.current;
    const cv = top.current;
    if (!v || !cv) return;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    ctx.clearRect(0, 0, v.cw, v.ch);
    applyWorld(ctx, v);
    const s = gameRef.current;
    const world = anim.current?.world ?? s.world;
    const now = performance.now();
    const balls = world.balls.filter((b) => b.inPlay || (b.n === 0 && drag.current?.mode === 'cue'));
    const d = drag.current;
    const cueBall = cueOf(world);
    const cuePos = d?.mode === 'cue' ? { x: d.x, y: d.y } : { x: cueBall.x, y: cueBall.y };
    for (const b of balls) drawShadow(ctx, b.n === 0 ? cuePos.x : b.x, b.n === 0 ? cuePos.y : b.y);
    // Cebe dusen toplar: cebe dogru kayip kuculur
    sinks.current = sinks.current.filter((k) => now - k.t0 < 320);
    for (const k of sinks.current) {
      const p = Math.min(1, (now - k.t0) / 320);
      const x = k.x + (k.px - k.x) * p;
      const y = k.y + (k.py - k.y) * p;
      ctx.globalAlpha = 1 - p * 0.8;
      drawBall(ctx, { n: k.n, x, y, vx: 0, vy: 0, inPlay: true, roll: 0 }, 0, 1 - p * 0.45);
      ctx.globalAlpha = 1;
    }
    const labelUp = v.portrait ? -Math.PI / 2 : 0;
    // Top sahipligi: benim toplarim yesil-altin halka, rakibinkiler kirmizi halka (gruplar belli olunca)
    const myG = s.groups[ME];
    if (myG && !anim.current) {
      const mine = new Set(targets(s, ME));
      ctx.lineWidth = 0.55;
      for (const b of balls) {
        if (b.n === 0) continue;
        const g = groupOf(b.n);
        const own = mine.has(b.n);
        const opp = !own && g !== null && g !== myG;
        if (!own && !opp) continue;
        ctx.strokeStyle = own ? 'rgba(120, 255, 170, 0.95)' : 'rgba(255, 96, 80, 0.75)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, R * 1.42, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    for (const b of balls) {
      const bb = b.n === 0 ? { ...b, x: cuePos.x, y: cuePos.y } : b;
      drawBall(ctx, bb, dirs.current.get(b.n) ?? 0, 1, labelUp);
    }
    // Elde top: beyazin etrafinda halka (gecersiz yerde kirmizi)
    if (!anim.current && s.phase === 'aim' && s.ballInHand && s.turn === ME) {
      ctx.strokeStyle = d?.mode === 'cue' && !d.ok ? 'rgba(255,90,70,0.95)' : 'rgba(255,224,140,0.9)';
      ctx.lineWidth = 0.5;
      ctx.setLineDash([1.2, 1]);
      ctx.beginPath();
      ctx.arc(cuePos.x, cuePos.y, R * 1.9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (s.isBreak) {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(0, 0, HEAD_X, H);
      }
    }
    // Nisan + istaka (benim siram ya da botun nisan alma ani)
    const showCue = !anim.current && s.phase === 'aim' && cueBall.inPlay && d?.mode !== 'cue' && (s.turn === ME || botAim.current.active);
    if (showCue) {
      const dx = Math.cos(aim.current);
      const dy = Math.sin(aim.current);
      if (s.turn === ME) {
        const a = castAim(world, cueBall.x, cueBall.y, dx, dy);
        const legal = !a.hitBall || s.isBreak || targets(s, ME).includes(a.hitBall.n);
        drawAim(ctx, cueBall.x, cueBall.y, dx, dy, a, legal);
      }
      drawCue(ctx, cueBall.x, cueBall.y, dx, dy, s.turn === ME ? powerRef.current : botAim.current.power);
    }
  }, []);

  /** Nisani en yakin, onu acik hedefe cevir (kolaylik). Acista ucgene doner. */
  const aimAtTarget = useCallback(
    (s: PoolState) => {
      const c = cueOf(s.world);
      if (!c.inPlay) return;
      if (s.isBreak) {
        aim.current = Math.atan2(H / 2 - c.y, (W * 3) / 4 - c.x);
        return;
      }
      const angle = (b: { x: number; y: number }) => Math.atan2(b.y - c.y, b.x - c.x);
      const near = targets(s, ME)
        .map((n) => s.world.balls.find((b) => b.n === n && b.inPlay)!)
        .filter(Boolean)
        .sort((p, q) => (p.x - c.x) ** 2 + (p.y - c.y) ** 2 - ((q.x - c.x) ** 2 + (q.y - c.y) ** 2));
      const open = near.find((b) => castAim(s.world, c.x, c.y, Math.cos(angle(b)), Math.sin(angle(b))).hitBall?.n === b.n);
      const pick = open ?? near[0];
      if (pick) aim.current = angle(pick);
    },
    [ME],
  );

  const loopOnce = useRef<() => void>(() => {});
  const kick = useCallback(() => {
    if (!raf.current) raf.current = requestAnimationFrame(() => loopOnce.current());
  }, []);

  // Fizik dongusu: sabit adim, kare basina en fazla 50 ms
  const announce = useCallback(
    (next: PoolState) => {
      const ls = next.lastShot;
      if (!ls) return;
      const mine = ls.shooter === ME;
      const name = names[ls.shooter];
      if (next.phase === 'gameOver') {
        const iWon = next.winner === ME;
        play(iWon ? 'win' : 'notify');
        const won = ls.eightResult === 'win';
        say(mine ? t(won ? 'bilardo.youEightIn' : 'bilardo.youEightLost') : t(won ? 'bilardo.eightIn' : 'bilardo.eightLost', { name }), { tone: iWon ? 'gold' : 'red', ms: 6000 });
      } else if (ls.foul) {
        const opp = names[BOT];
        say(t(`bilardo.foul.${ls.foul}`), { tone: 'red', ms: 3800, sub: mine ? t('bilardo.foul.hand', { opp }) : t('bilardo.foul.handMe') });
      } else if (ls.assigned) {
        const g = t(`bilardo.${mine ? ls.assigned : ls.assigned === 'solids' ? 'stripes' : 'solids'}`);
        say(t('bilardo.legendMine', { group: g }), { tone: 'gold', ms: 3400 });
      } else if (ls.eightResult === 'respot') say(t('bilardo.respot'));
      else if (ls.keepsTurn) say(mine ? t('bilardo.youAgain') : t('bilardo.again', { name }));
      if (next.phase === 'aim' && next.turn === ME && (!mine || ls.foul)) play('turn');
    },
    [names, say, t, ME, BOT],
  );

  const startAnim = useRef<(before: PoolState, dx: number, dy: number, pw: number, seq?: number) => void>(() => {});

  /** Cevrimici: sunucunun durumunu ekrana isle (atis canlandirmasi bittiyse). */
  const applyPub = useCallback(
    (p: BilardoServerState) => {
      const next = stripShot(p);
      const seq = p.shot?.seq ?? 0;
      const fresh = seq > appliedSeq.current;
      appliedSeq.current = seq;
      if (fresh) announce(next);
      gameRef.current = next;
      setGame(next);
      setShooting(false);
    },
    [announce],
  );

  const finishShot = useCallback(
    (a: Anim) => {
      anim.current = null;
      for (const b of a.world.balls) (b.vx = 0), (b.vy = 0);
      if (online) {
        const p = pubRef.current!;
        const seq = p.shot?.seq ?? 0;
        if (seq > (a.seq ?? 0) && p.shot) {
          // Bu arada yeni atis(lar) geldi: en yenisini canlandir
          const sh = p.shot;
          startAnim.current({ ...stripShot(p), world: sh.before, turn: sh.shooter }, sh.dx, sh.dy, sh.power, sh.seq);
        } else if (seq === (a.seq ?? 0)) applyPub(p);
        else {
          // Kendi atisim: sunucunun cevabi bekleniyor (gelince efekt isler)
          gameRef.current = { ...a.before, world: a.world };
          setGame(gameRef.current);
        }
        return;
      }
      const next = resolveShot(a.before, a.world, a.ev);
      announce(next);
      gameRef.current = next;
      setGame(next);
      setShooting(false);
    },
    [online, announce, applyPub],
  );

  loopOnce.current = () => {
    raf.current = 0;
    const a = anim.current;
    const now = performance.now();
    if (a) {
      a.acc += Math.min(0.05, (now - a.last) / 1000);
      a.last = now;
      while (a.acc >= DT) {
        step(a.world, a.ev);
        a.acc -= DT;
        if (!moving(a.world)) break;
      }
      // Sesler (kare basina en fazla 2)
      const hits = a.ev.hits!.slice(a.seenHits);
      a.seenHits = a.ev.hits!.length;
      hits.sort((p, q) => q.v - p.v).slice(0, 2).forEach((h) => h.v > 8 && playPool(h.kind, h.v / 500));
      // Cebe dusenler
      for (const n of a.ev.pocketed.slice(a.seenPocket)) {
        const b = a.world.balls.find((x) => x.n === n)!;
        const p = nearestPocket(b.x, b.y);
        sinks.current.push({ n, x: b.x, y: b.y, px: p.x, py: p.y, t0: now });
        playPool('pocket');
      }
      a.seenPocket = a.ev.pocketed.length;
      for (const b of a.world.balls) if (b.vx || b.vy) dirs.current.set(b.n, Math.atan2(b.vy, b.vx));
      if (!moving(a.world)) finishShot(a);
    }
    draw();
    if (anim.current || sinks.current.length || botAim.current.active || pulling) kick();
  };

  startAnim.current = (before, dx, dy, pw, seq) => {
    const world = strike(before.world, dx, dy, pw);
    dirs.current.set(0, Math.atan2(dy, dx));
    anim.current = { before, world, ev: { firstContact: null, pocketed: [], railAfterContact: false, hits: [] }, acc: 0, last: performance.now(), seenPocket: 0, seenHits: 0, seq };
    playPool('cue', 0.3 + pw * 0.7);
    setShooting(true);
    kick();
  };

  const shoot = useCallback(
    (pw: number) => {
      const s = gameRef.current;
      if (s.phase !== 'aim' || anim.current) return;
      const dx = Math.cos(aim.current);
      const dy = Math.sin(aim.current);
      powerRef.current = 0;
      setPower(0);
      if (online) {
        const seq = appliedSeq.current + 1;
        const cue = cueOf(s.world);
        const place = s.ballInHand ? { x: cue.x, y: cue.y } : undefined;
        startAnim.current(s, dx, dy, pw, seq);
        online.send({ type: 'shoot', dx, dy, power: pw, ...(place ? { place } : {}) }).then((ok) => {
          if (ok) return;
          // Sunucu reddetti: canlandirmayi birak, sunucudaki duruma don
          anim.current = null;
          sinks.current = [];
          if (pubRef.current) applyPub(pubRef.current);
        });
        return;
      }
      startAnim.current(s, dx, dy, pw);
    },
    [online, applyPub],
  );

  // Cevrimici: sunucudan yeni durum geldi
  useEffect(() => {
    const p = online?.pub;
    if (!p) return;
    const seq = p.shot?.seq ?? 0;
    const a = anim.current;
    if (a) {
      // Bir atis canlaniyor: bitince finishShot en yeni duruma bakar
      return;
    }
    if (seq > appliedSeq.current && p.shot) {
      const sh = p.shot;
      if (shooting) {
        // Kendi atisim bitti, cevap simdi geldi
        applyPub(p);
        return;
      }
      startAnim.current({ ...stripShot(p), world: sh.before, turn: sh.shooter }, sh.dx, sh.dy, sh.power, sh.seq);
      return;
    }
    // Elde top: ayni durum yeniden gelirse beyazi koydugum yer bozulmasin
    const cur = gameRef.current;
    if (seq === appliedSeq.current && cur.phase === 'aim' && p.phase === 'aim' && cur.ballInHand && cur.turn === ME && p.turn === ME) return;
    if (seq === appliedSeq.current) applyPub(p);
  }, [online?.pub]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------- Boyut / sabit katman ----------------
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      // Tuval butun genisligi kaplar (istaka kesilmesin); masa iki kolonun arasina sigar
      const area = fitBox.current!;
      const v = makeView(area.clientWidth, height, dpr);
      v.ox += area.offsetLeft;
      v.cw = width;
      // Bildirim ve ipucu, cizilen cuhanin sinirlarina gore yerlesir
      const [cw, ch] = v.portrait ? [H, W] : [W, H];
      Object.entries({ x: v.ox, y: v.oy, w: cw * v.s, h: ch * v.s }).forEach(([k, n]) => el.style.setProperty(`--cloth-${k}`, `${n}px`));
      viewRef.current = v;
      for (const c of [base.current, top.current]) {
        if (!c) continue;
        c.width = Math.round(width * dpr);
        c.height = Math.round(height * dpr);
        c.style.width = `${width}px`;
        c.style.height = `${height}px`;
      }
      drawTable(base.current!.getContext('2d')!, v);
      draw();
    };
    fit();
    let alive = true;
    pocketReady.then(() => alive && fit());
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [draw]);

  useEffect(() => {
    draw();
  }, [game, draw]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // Elde top: beyaz masada degilse uygun bir yere koy
  useEffect(() => {
    if (game.phase !== 'aim' || !game.ballInHand || shooting) return;
    if (!cueOf(game.world).inPlay) {
      try {
        const p = defaultSpot(game);
        const next = placeCue(game, p.x, p.y);
        gameRef.current = next;
        setGame(next);
      } catch {
        /* yer bulunamazsa bir sonraki cizimde tekrar denenir */
      }
    }
  }, [game, shooting]);

  // Siram gelince (masaya sonradan girince de) nisan kendi topuma donuk baslar
  const cueReady = cueOf(game.world).inPlay;
  useEffect(() => {
    if (!myTurn || !cueReady) return;
    aimAtTarget(gameRef.current);
    draw();
  }, [game.shotNo, myTurn, cueReady, aimAtTarget, draw]);

  // ---------------- Bot ----------------
  useEffect(() => {
    if (online || game.phase !== 'aim' || game.turn !== BOT || shooting) return;
    let cancelled = false;
    const timers: number[] = [];
    timers.push(
      window.setTimeout(() => {
        if (cancelled) return;
        let s = gameRef.current;
        if (s.ballInHand) {
          // Yerlestirme: yeniden cizim tetiklemeden (bu efekt iptal olmasin); vurusta state'e islenir
          try {
            const p = choosePlacement(s, cryptoRng);
            s = placeCue(s, p.x, p.y);
          } catch {
            const p = defaultSpot(s);
            s = placeCue(s, p.x, p.y);
          }
          gameRef.current = s;
        }
        const shot = chooseShot(s, cryptoRng, level);
        const target = Math.atan2(shot.dy, shot.dx);
        const from = aim.current;
        let delta = target - from;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        botAim.current = { power: 0, active: true };
        const t0 = performance.now();
        const AIM_MS = 650;
        const POW_MS = 450;
        const tick = () => {
          if (cancelled) return;
          const e = performance.now() - t0;
          const p = Math.min(1, e / AIM_MS);
          aim.current = from + delta * (1 - (1 - p) ** 3);
          botAim.current.power = e > AIM_MS ? Math.min(1, (e - AIM_MS) / POW_MS) * shot.power : 0;
          draw();
          if (e < AIM_MS + POW_MS + 120) requestAnimationFrame(tick);
          else {
            botAim.current = { power: 0, active: false };
            aim.current = target;
            shoot(shot.power);
          }
        };
        requestAnimationFrame(tick);
      }, 700 + Math.random() * 400),
    );
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      botAim.current = { power: 0, active: false };
    };
  }, [game, shooting, level, draw, shoot, online, BOT]);

  // ---------------- Giris: nisan / beyazi yerlestirme ----------------
  const pt = (e: RPointerEvent) => {
    const point = localGamePoint(top.current!, e.clientX, e.clientY);
    return toWorld(viewRef.current!, point.x, point.y);
  };
  const onDown = (e: RPointerEvent) => {
    if (!myTurnRef.current || !viewRef.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const p = pt(e);
    const s = gameRef.current;
    setTouched(s.shotNo);
    const c = cueOf(s.world);
    const grab = Math.max(R * 2.2, 26 / viewRef.current.s);
    if (s.ballInHand && (p.x - c.x) ** 2 + (p.y - c.y) ** 2 < grab * grab) {
      drag.current = { mode: 'cue', x: c.x, y: c.y, ok: true };
    } else {
      drag.current = { mode: 'aim', x: p.x, y: p.y, ok: true };
      aim.current = Math.atan2(p.y - c.y, p.x - c.x);
    }
    draw();
  };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = pt(e);
    const s = gameRef.current;
    if (d.mode === 'cue') {
      d.x = Math.max(R, Math.min((s.isBreak ? HEAD_X : W) - R, p.x));
      d.y = Math.max(R, Math.min(H - R, p.y));
      d.ok = validCuePlacement(s, d.x, d.y);
    } else {
      const c = cueOf(s.world);
      aim.current = Math.atan2(p.y - c.y, p.x - c.x);
    }
    draw();
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.mode === 'cue') {
      const s = gameRef.current;
      if (d.ok) {
        const next = placeCue(s, d.x, d.y);
        gameRef.current = next;
        setGame(next);
        aimAtTarget(next);
        playPool('rail', 0.2);
      } else say(t('bilardo.badSpot'), { tone: 'red' });
    }
    draw();
  };

  // Ince ayar: basili tutunca tekrarlar
  const nudgeTimer = useRef<number | null>(null);
  const nudge = (dir: number) => {
    const once = () => {
      aim.current += dir * 0.0045;
      draw();
    };
    once();
    nudgeTimer.current = window.setInterval(once, 60);
  };
  const stopNudge = () => {
    if (nudgeTimer.current) window.clearInterval(nudgeTimer.current);
    nudgeTimer.current = null;
  };

  // Guc cubugu: bas, cek, birak -> vurus
  const barRef = useRef<HTMLDivElement>(null);
  const setPw = (e: RPointerEvent) => {
    const bar = barRef.current!;
    // Yatay ekranda cubuk dikey durur (asagi cektikce guc artar), dikeyde yatay
    const pt = localGamePoint(bar, e.clientX, e.clientY);
    const vertical = bar.clientHeight > bar.clientWidth;
    const p = Math.max(0, Math.min(1, vertical ? pt.y / bar.clientHeight : pt.x / bar.clientWidth));
    powerRef.current = p;
    setPower(p);
    draw();
  };
  const barDown = (e: RPointerEvent) => {
    if (!myTurnRef.current || !cueOf(gameRef.current.world).inPlay) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setPulling(true);
    setTouched(gameRef.current.shotNo);
    setPw(e);
  };
  const barMove = (e: RPointerEvent) => pulling && setPw(e);
  const barUp = () => {
    if (!pulling) return;
    setPulling(false);
    const p = powerRef.current;
    if (p < MIN_PULL) {
      powerRef.current = 0;
      setPower(0);
      draw();
      return;
    }
    shoot(p);
  };

  const restart = (lv: BotLevel = level) => {
    anim.current = null;
    sinks.current = [];
    setLevel(lv);
    const s = newMatch(cryptoRng, ME);
    gameRef.current = s;
    setGame(s);
    setShooting(false);
    setConfirm(null);
  };

  // ---------------- Arayuz ----------------
  const groupLabel = (g: Group | null) => (g ? t(`bilardo.${g}`) : t('bilardo.open'));
  const remaining = (g: Group | null) => {
    if (!g) return [];
    return [1, 2, 3, 4, 5, 6, 7].map((k) => (g === 'stripes' ? k + 8 : k));
  };
  const inPlay = new Set(game.world.balls.filter((b) => b.inPlay).map((b) => b.n));
  const won = game.winner === ME;
  const status =
    game.phase === 'gameOver'
      ? won
        ? watching
          ? t('pisti.winnerIs', { name: names[ME] })
          : t('bilardo.youWon')
        : t('bilardo.youLost', { name: names[BOT] })
      : shooting
        ? t('bilardo.rolling')
        : game.turn === BOT
          ? t(online && !online.bots[BOT] ? 'bilardo.oppTurn' : 'bilardo.botThinking', { name: names[BOT] })
          : watching
            ? t('bilardo.oppTurn', { name: names[ME] })
            : t('pisti.yourTurn');
  // Ipucu: acis, elde top ve 8 her seferinde; "nasil vurulur" yalnizca ilk iki sirada
  if (myTurn && !game.isBreak && !game.ballInHand && taught.current.size < 2) taught.current.add(game.shotNo);
  const hint =
    !myTurn || toast || touched === game.shotNo
      ? ''
      : game.isBreak
        ? t('bilardo.breakHint')
        : game.ballInHand
          ? t('bilardo.ballInHand')
          : groupCleared(game)
            ? t('bilardo.goEight')
            : taught.current.has(game.shotNo)
              ? t('bilardo.yourShot')
              : '';
  // Ipucu, altinda en az top kalan yerde durur (ust / alt, sol / orta / sag)
  const covered = ([x, y]: readonly [number, number]) =>
    game.world.balls.filter((b) => b.inPlay && Math.abs(b.x / W - x) < 0.27 && Math.abs(b.y / H - y) < 0.17).reduce((n, b) => n + (b.n === 0 ? 5 : 1), 0);
  const spot = hint ? HINT_SPOTS.reduce((a, b) => (covered(b) < covered(a) ? b : a)) : HINT_SPOTS[0];

  const Plate = ({ p }: { p: 0 | 1 }) => {
    const g = game.groups[p];
    const active = game.turn === p && game.phase === 'aim';
    return (
      <div className={`pool-plate ${active ? 'is-turn' : ''}`}>
        <span className={`avatar ${active ? 'avatar--turn' : ''}`}>
          <SeatFace name={names[p]} me={p === ME} />
        </span>
        <span className="pool-plate__meta">
          <strong>
            {names[p]} {(online ? online.bots[p] : p === BOT) && <em className="botbadge">{t('common.bot')}</em>}
          </strong>
          <span className="pool-plate__balls">
            <small className={g ? (p === ME ? 'is-mine' : 'is-opp') : ''}>{groupLabel(g)}</small>
            {remaining(g).map((n) => (
              <i key={n} className={`mini ${n > 8 ? 'mini--stripe' : ''} ${inPlay.has(n) ? '' : 'is-gone'}`} style={{ ['--c' as string]: miniColor(n) }} />
            ))}
            {g && remaining(g).every((n) => !inPlay.has(n)) && <i className="mini mini--eight" />}
          </span>
        </span>
      </div>
    );
  };

  return (
    <div className={`pool ${shooting ? 'is-shooting' : ''}`}>
      <header className="pool-bar">
        <button className="iconbtn" onClick={() => setConfirm('exit')} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <Plate p={ME} />
        <div className={`pool-mid ${myTurn ? 'is-on' : ''} ${pulling ? 'is-pull' : ''} ${pulling && power < MIN_PULL ? 'is-cancel' : ''}`}>
          <span className="pool-status" role="status">{pulling ? t('bilardo.shotCancel') : status}</span>
          {pulling ? <b className="pool-pct">{Math.round(power * 100)}%</b> : game.phase === 'aim' && !shooting && <b className="pool-clock" aria-hidden="true" />}
        </div>
        <Plate p={BOT} />
        {!online && (
          <button className="iconbtn" onClick={() => setConfirm('restart')} aria-label={t('bilardo.restart')}>
            ⟳
          </button>
        )}
        <button className="iconbtn" onClick={() => setShowHelp(true)} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <section className="pool-stage" ref={wrap}>
        <canvas ref={base} className="pool-cv" />
        <canvas ref={top} className="pool-cv pool-cv--top" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
        <div className="pool-lamp" aria-hidden="true" />
        <div className="pool-fit" ref={fitBox} />
        <div className="pool-cloth">
          {toast && (
            <div key={toast.k} className={`pool-toast ${toast.tone ? `is-${toast.tone}` : ''}`} role="status">
              <b>{toast.text}</b>
              {toast.sub && <span>{toast.sub}</span>}
            </div>
          )}
          {hint && <div className="pool-hint" style={{ left: `${spot[0] * 100}%`, top: `${spot[1] * 100}%` }}>{hint}</div>}
        </div>
      </section>

      <footer className="pool-foot">
        <div className="pool-ctrl">
          <div
            ref={barRef}
            className={`pool-power ${myTurn ? 'is-on' : ''} ${pulling ? 'is-pull' : ''}`}
            onPointerDown={barDown}
            onPointerMove={barMove}
            onPointerUp={barUp}
            onPointerCancel={barUp}
            role="slider"
            aria-label={t('bilardo.power')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(power * 100)}
            style={{ ['--pw' as string]: power }}
          >
            <i className="pool-power__fill" />
            <span className="pool-power__arrows" aria-hidden="true" />
            <b className="pool-power__knob" />
          </div>
          <div className="pool-nudges">
            <button className="pool-nudge" disabled={!myTurn} onPointerDown={() => nudge(-1)} onPointerUp={stopNudge} onPointerLeave={stopNudge} onPointerCancel={stopNudge} aria-label={t('bilardo.left')}>
              ◀
            </button>
            <button className="pool-nudge" disabled={!myTurn} onPointerDown={() => nudge(1)} onPointerUp={stopNudge} onPointerLeave={stopNudge} onPointerCancel={stopNudge} aria-label={t('bilardo.right')}>
              ▶
            </button>
          </div>
        </div>
      </footer>

      {game.phase === 'gameOver' && (
        <>
          <WinFx win={won} />
          {!online && <Modal title={won ? t('bilardo.youWon') : t('bilardo.youLost', { name: names[BOT] })} onClose={() => restart()} hideX>
            <p className="pool-end">{won ? <><GIcon name="trophy" /> </> : <><Emo e="🎱" /> </>}{t(won ? 'bilardo.wonText' : 'bilardo.lostText')}</p>
            <div className="seg">
              {(['easy', 'normal'] as const).map((lv) => (
                <button key={lv} className={level === lv ? 'is-on' : ''} onClick={() => setLevel(lv)}>
                  {t(`bilardo.level_${lv}`)}
                </button>
              ))}
            </div>
            <div className="modal__actions">
              <button className="btn btn--ghost" onClick={onExit}>
                {t('pisti.leave')}
              </button>
              <button className="btn btn--gold" onClick={() => restart()}>
                {t('pisti.playAgain')}
              </button>
            </div>
          </Modal>}
        </>
      )}

      {showHelp && (
        <Modal title={t('bilardo.rulesTitle')} onClose={() => setShowHelp(false)}>
          <ul className="rules">
            {(t('bilardo.rules', { returnObjects: true }) as string[]).map((r, i) => (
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

      {confirm && (
        <Modal title={confirm === 'exit' ? t('pisti.leaveTitle') : t('bilardo.restartTitle')} onClose={() => setConfirm(null)}>
          <p>{confirm === 'exit' ? (online ? t('online.leaveDuel') : t('pisti.leaveText')) : t('bilardo.restartText')}</p>
          {confirm === 'restart' && (
            <div className="seg">
              {(['easy', 'normal'] as const).map((lv) => (
                <button key={lv} className={level === lv ? 'is-on' : ''} onClick={() => setLevel(lv)}>
                  {t(`bilardo.level_${lv}`)}
                </button>
              ))}
            </div>
          )}
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setConfirm(null)}>
              {t('common.cancel')}
            </button>
            <button className="btn" onClick={() => (confirm === 'exit' ? onExit() : restart())}>
              {confirm === 'exit' ? t('pisti.leave') : t('bilardo.restart')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );

  function groupCleared(s: PoolState) {
    const g = s.groups[ME];
    return !!g && !s.world.balls.some((b) => b.inPlay && groupOf(b.n) === g);
  }
}

function miniColor(n: number) {
  const c: Record<number, string> = { 1: '#f2c230', 2: '#1f4fbf', 3: '#d0302a', 4: '#5b2a8a', 5: '#f07a1a', 6: '#1d7a3e', 7: '#7a1f1f' };
  return c[n > 8 ? n - 8 : n];
}
