// Carpan Rulet ekrani (tek kisilik, cevrimdisi). Antrenman bakiyesiyle oynanir; hesaptaki gercek ciplere dokunmaz.
// Tur akisi: bahis -> simsek cakmasi -> cark donusu -> odeme ve ozet -> yeni tur.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng } from '../cards';
import { colorOf, drawLightning, settle, spinNumber, SPOTS, STRAIGHT_PAYS, totalOf, WHEEL, type Bets, type Lightning, type RoundResult } from './engine';
import { Modal } from '../../ui/Modal';
import { play, playRulet } from '../../ui/sfx';
import { useSettings } from '../../net/settings';
import { Emo } from '../../ui/Emoji';
import { useTurnClock } from '../../ui/Celebrate';
import type { RuletAction, RuletState } from '../../server/ruletAdapter';
import './rulet.css';

/** Cevrimici masa: herkes ayni carkta; puanlar ve tur sonucu sunucudan gelir. */
export interface RuletOnlineProps {
  pub: RuletState;
  me: number;
  names: string[];
  bots: boolean[];
  deadline: number | null;
  send: (a: RuletAction) => Promise<boolean>;
}
/** Cevrimici bir turda konabilecek en fazla bahis (sunucuyla ayni). */
const ONLINE_MAX_BET = 500;

const CHIPS = [1, 5, 25, 100, 500] as const;
const START_BALANCE = 10_000;
const AUTO_SECONDS = 15;
const STORE = 'ludora.rulet.v1';
const STEP = 360 / 37;

type Phase = 'bet' | 'strike' | 'spin' | 'result';
interface Hist {
  n: number;
  /** kazanan sayi simsekliyse carpani */
  m?: number;
}
interface Saved {
  balance: number;
  history: Hist[];
  lastBets: Bets | null;
  best: number;
}

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? '') as Saved;
    if (typeof s.balance === 'number' && Array.isArray(s.history)) return { ...s, best: s.best ?? 0, lastBets: s.lastBets ?? null };
  } catch {
    /* ilk acilis */
  }
  return { balance: START_BALANCE, history: [], lastBets: null, best: 0 };
}

const chipTone = (v: number) => (v >= 500 ? 'c500' : v >= 100 ? 'c100' : v >= 25 ? 'c25' : v >= 5 ? 'c5' : 'c1');
const short = (v: number) => (v >= 10_000 ? `${Math.round(v / 1000)}K` : v >= 1000 ? `${(v / 1000).toFixed(1).replace('.0', '')}K` : String(v));

// --- Cark ---------------------------------------------------------------
const pt = (r: number, a: number) => {
  const rad = (a * Math.PI) / 180;
  return `${(r * Math.sin(rad)).toFixed(2)} ${(-r * Math.cos(rad)).toFixed(2)}`;
};
const wedge = (i: number, r0: number, r1: number) => {
  const a0 = (i - 0.5) * STEP;
  const a1 = (i + 0.5) * STEP;
  return `M${pt(r0, a0)} L${pt(r1, a0)} A${r1} ${r1} 0 0 1 ${pt(r1, a1)} L${pt(r0, a1)} A${r0} ${r0} 0 0 0 ${pt(r0, a0)}Z`;
};
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const norm180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

function WheelSvg({ wheelRef, ballRef, lit }: { wheelRef: React.Ref<SVGGElement>; ballRef: React.Ref<SVGGElement>; lit: Lightning[] }) {
  const litSet = new Set(lit.map((l) => l.num));
  return (
    <svg viewBox="-100 -100 200 200" className="rl-wheel__svg" aria-hidden="true">
      <image href="/rulet/rim.webp" x="-100" y="-100" width="200" height="200" />
      <g ref={wheelRef}>
        {WHEEL.map((n, i) => (
          <path key={n} d={wedge(i, 34, 54.5)} fill={n === 0 ? '#138a4a' : colorOf(n) === 'red' ? '#b3191f' : '#151515'} stroke="#d9ae4f" strokeWidth=".45" />
        ))}
        {WHEEL.map((n, i) => (
          <g key={`t${n}`} transform={`rotate(${i * STEP})`}>
            <text y="-49.5" textAnchor="middle" dominantBaseline="middle" className={`rl-wheel__num ${litSet.has(n) ? 'is-lit' : ''}`}>
              {n}
            </text>
          </g>
        ))}
        <circle r="45" fill="none" stroke="#d9ae4f" strokeWidth=".35" opacity=".7" />
        <circle r="34.5" fill="#2a1606" stroke="#d9ae4f" strokeWidth="1" />
        <image href="/rulet/center.webp" x="-34.5" y="-34.5" width="69" height="69" />
      </g>
      <g ref={ballRef} className="rl-wheel__ball">
        <image href="/rulet/ball.webp" x="-3.8" y="-75.8" width="7.6" height="7.6" />
      </g>
    </svg>
  );
}

// --- Masa ---------------------------------------------------------------
const ROWS = 13; // 0 satiri + 12 sayi satiri (sicak bolge katmani)
const xAt = (c: number) => `calc((100% - var(--gw)) * ${c / 3})`;
const xGut = 'calc(100% - var(--gw) / 2)';
const yAt = (r: number) => `${(r / ROWS) * 100}%`;

interface Hot {
  key: string;
  left: string;
  top: string;
}
function hotspots(): Hot[] {
  const out: Hot[] = [];
  for (let n = 1; n <= 36; n++) {
    const c = (n - 1) % 3;
    const r = Math.floor((n - 1) / 3) + 1;
    if (c < 2) out.push({ key: `s:${n}-${n + 1}`, left: xAt(c + 1), top: yAt(r + 0.5) });
    if (n + 3 <= 36) out.push({ key: `s:${n}-${n + 3}`, left: xAt(c + 0.5), top: yAt(r + 1) });
    if (c < 2 && n + 4 <= 36) out.push({ key: `c:${n}`, left: xAt(c + 1), top: yAt(r + 1) });
  }
  for (const n of [1, 2, 3]) out.push({ key: `s:0-${n}`, left: xAt(n - 0.5), top: yAt(1) });
  out.push({ key: 'st:0-1-2', left: xAt(1), top: yAt(1) });
  out.push({ key: 'st:0-2-3', left: xAt(2), top: yAt(1) });
  out.push({ key: 'c:0', left: xGut, top: yAt(1) });
  for (let r = 0; r < 12; r++) out.push({ key: `st:${r}`, left: xGut, top: yAt(r + 1.5) });
  for (let r = 0; r < 11; r++) out.push({ key: `l:${r}`, left: xGut, top: yAt(r + 2) });
  return out;
}
const HOTS = hotspots();

const OUTSIDE: { key: string; col: number; row: string; label: string }[] = [
  { key: 'low', col: 1, row: '2 / 4', label: '1-18' },
  { key: 'even', col: 1, row: '4 / 6', label: 'even' },
  { key: 'red', col: 1, row: '6 / 8', label: 'red' },
  { key: 'black', col: 1, row: '8 / 10', label: 'black' },
  { key: 'odd', col: 1, row: '10 / 12', label: 'odd' },
  { key: 'high', col: 1, row: '12 / 14', label: '19-36' },
  { key: 'dz:1', col: 2, row: '2 / 6', label: '1-12' },
  { key: 'dz:2', col: 2, row: '6 / 10', label: '13-24' },
  { key: 'dz:3', col: 2, row: '10 / 14', label: '25-36' },
];

function Chip({ v }: { v: number }) {
  return <span className={`rl-chip rl-chip--${chipTone(v)}`}>{short(v)}</span>;
}

// --- Oyun ---------------------------------------------------------------
export default function RuletGame({ onExit, online }: { onExit: () => void; online?: RuletOnlineProps }) {
  const { t, i18n } = useTranslation();
  const { settings, set } = useSettings();
  const fmt = useCallback((n: number) => n.toLocaleString(i18n.language), [i18n.language]);

  const [saved, setSaved] = useState<Saved>(load);
  const [bets, setBets] = useState<Bets>({});
  const [undo, setUndo] = useState<Bets[]>([]);
  const [chip, setChip] = useState<number>(5);
  const [phase, setPhase] = useState<Phase>('bet');
  const [lit, setLit] = useState<Lightning[]>([]);
  const [shown, setShown] = useState(0); // kac simsek gosterildi
  const [result, setResult] = useState<RoundResult | null>(null);
  const [auto, setAuto] = useState(false);
  const [left, setLeft] = useState(AUTO_SECONDS);
  const [toast, setToast] = useState<string | null>(null);
  const [modal, setModal] = useState<'help' | 'stats' | null>(null);
  const [hover, setHover] = useState<number[]>([]);
  const [sent, setSent] = useState(false);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [lastLocal, setLastLocal] = useState<Bets | null>(null);
  const pub = online?.pub;
  useTurnClock(online?.deadline ?? null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!online?.deadline) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [online?.deadline]);
  const secsLeft = online?.deadline ? Math.max(0, Math.ceil((online.deadline - now) / 1000)) : null;

  const wheelRef = useRef<SVGGElement>(null);
  const ballRef = useRef<SVGGElement>(null);
  const wheelAng = useRef(0);
  const raf = useRef(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    if (!online) localStorage.setItem(STORE, JSON.stringify(saved));
  }, [saved, online]);
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      timers.current.forEach((x) => clearTimeout(x));
    },
    [],
  );
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  const staked = totalOf(bets);
  const pending = phase === 'strike' || phase === 'spin';
  const balance = pub && online ? (pub.points[online.me] ?? 0) : saved.balance;
  /** Bu turda konabilecek en fazla (cevrimicide tur basi sinir var). */
  const cap = online ? Math.min(balance, ONLINE_MAX_BET) : balance;
  const ready = !!(pub && online && pub.phase === 'bet' && (pub.bets[online.me] !== null || sent));
  const canBet = phase === 'bet' && (!online || (pub?.phase === 'bet' && !ready));
  const lastBets = online ? lastLocal : saved.lastBets;
  // Sonuc bakiyeye tur basinda yazilir (cikilsa da kaybolmaz); ekranda top durana kadar eski deger gorunur.
  const shownBalance = pending && result ? balance - result.net : balance;
  const available = balance - (phase === 'bet' ? staked : 0);

  const later = (ms: number, f: () => void) => {
    timers.current.push(window.setTimeout(f, ms));
  };

  // ---- bahis islemleri
  const change = (next: Bets) => {
    setUndo((u) => [...u.slice(-49), bets]);
    setBets(next);
  };
  const place = (key: string) => {
    if (!canBet) return;
    if (staked + chip > cap) {
      setToast(online && staked + chip <= balance ? t('rulet.maxBet', { n: ONLINE_MAX_BET }) : t('rulet.noFunds'));
      return;
    }
    change({ ...bets, [key]: (bets[key] ?? 0) + chip });
    play('chip');
  };
  const doUndo = () => {
    if (!canBet || !undo.length) return;
    setBets(undo[undo.length - 1]!);
    setUndo((u) => u.slice(0, -1));
  };
  const clear = () => canBet && staked > 0 && change({});
  const rebet = () => {
    const lb = lastBets;
    if (!canBet || !lb) return;
    if (totalOf(lb) > cap) return setToast(t('rulet.noFunds'));
    change({ ...lb });
    play('chip');
  };
  const double = () => {
    if (!canBet || !staked) return;
    if (staked * 2 > cap) return setToast(t('rulet.noFunds'));
    change(Object.fromEntries(Object.entries(bets).map(([k, v]) => [k, v * 2])));
    play('chip');
  };

  // ---- cark animasyonu
  const setBall = (ang: number, r: number, vis: boolean) => {
    const b = ballRef.current;
    if (!b) return;
    b.setAttribute('transform', `rotate(${ang}) translate(0 ${-(r - 72)})`);
    b.style.opacity = vis ? '1' : '0';
  };
  const spinWheel = (num: number, onDone: () => void) => {
    const i = WHEEL.indexOf(num);
    const start = wheelAng.current;
    let target = -i * STEP;
    while (target < start + 360 * 3) target += 360;
    const dur = settings.reduceMotion ? 1600 : online ? 3800 : 6000;
    const turns = settings.reduceMotion ? 2 : online ? 5 : 7;
    const t0 = performance.now();
    let lastPocket = 0;
    let dropped = false;
    const frame = (now: number) => {
      const tt = Math.min(1, (now - t0) / dur);
      const e = 1 - (1 - tt) ** 3;
      const w = start + (target - start) * e;
      wheelRef.current?.setAttribute('transform', `rotate(${w})`);
      const free = -(1 - (1 - (1 - tt) ** 2)) * turns * 360;
      const follow = w + i * STEP;
      const blend = smooth(0.68, 0.9, tt);
      const ang = free + blend * norm180(follow - free);
      const fall = smooth(0.55, 0.82, tt);
      const bounce = tt > 0.6 && tt < 0.9 ? Math.abs(Math.sin(tt * 70)) * 3 * (1 - smooth(0.7, 0.9, tt)) : 0;
      const r = 72 - fall * 32 + bounce;
      setBall(ang, r, true);
      if (tt > 0.5 && tt < 0.88) {
        const pocket = Math.floor(norm180(ang - w) / STEP);
        if (pocket !== lastPocket) {
          lastPocket = pocket;
          playRulet('tick', 0.6 - tt * 0.4);
        }
      }
      if (!dropped && tt > 0.86) {
        dropped = true;
        playRulet('drop');
      }
      if (tt < 1) raf.current = requestAnimationFrame(frame);
      else {
        wheelAng.current = target % 360;
        wheelRef.current?.setAttribute('transform', `rotate(${wheelAng.current})`);
        setBall(i * STEP + wheelAng.current, 40, true);
        onDone();
      }
    };
    raf.current = requestAnimationFrame(frame);
  };

  // ---- tur
  const spin = () => {
    if (phase !== 'bet' || staked <= 0) return;
    if (staked > saved.balance) return setToast(t('rulet.noFunds'));
    const L = drawLightning(cryptoRng);
    const num = spinNumber(cryptoRng);
    const res = settle(bets, num, L);
    const hit = L.find((l) => l.num === num);
    setSaved((s) => ({
      balance: s.balance + res.net,
      lastBets: bets,
      history: [...s.history, { n: num, ...(hit ? { m: hit.mult } : {}) }].slice(-200),
      best: Math.max(s.best, res.net),
    }));
    animate(res, L);
  };

  /** Simsekleri cakar, carki dondurur, sonucu gosterir (cevrimicide sunucunun sonucuyla). */
  const animate = (res: RoundResult, L: Lightning[]) => {
    const num = res.number;
    setResult(res);
    setLit(L);
    setShown(0);
    setPhase('strike');
    setBall(0, 72, false);
    const gap = settings.reduceMotion ? 250 : online ? 400 : 750;
    L.forEach((_, k) =>
      later(400 + k * gap, () => {
        setShown(k + 1);
        playRulet('thunder');
      }),
    );
    later(400 + L.length * gap + (online ? 450 : 700), () => {
      setPhase('spin');
      later(250, () =>
        spinWheel(num, () => {
          setPhase('result');
          if (res.net > 0) play('win');
        }),
      );
    });
  };

  // ---- cevrimici: hazir (bahsi sunucuya gonder)
  const sendReady = async () => {
    if (!online || !canBet) return;
    setSent(true);
    if (staked) setLastLocal(bets);
    const ok = await online.send({ type: 'bet', bets });
    if (!ok) setSent(false);
  };
  // sunucu turu sonuclandirinca canlandir
  const animatedRound = useRef(pub?.phase === 'bet' ? 0 : (pub?.last?.round ?? 0));
  useEffect(() => {
    if (!online || !pub?.last || pub.phase === 'bet' || pub.last.round <= animatedRound.current) return;
    animatedRound.current = pub.last.round;
    const mine = pub.last.seats[online.me];
    const res = settle(mine?.bets ?? {}, pub.last.number, pub.last.lightning);
    setBets(mine?.bets ?? {});
    animate(res, pub.last.lightning);
  }, [pub]); // eslint-disable-line react-hooks/exhaustive-deps
  // yeni tur baslayinca (sonuc gosterildiyse) masayi temizle
  useEffect(() => {
    if (!online || pub?.phase !== 'bet') return;
    if (phase === 'result') {
      const id = window.setTimeout(() => nextRound(), 1200);
      return () => clearTimeout(id);
    }
    if (phase === 'bet') setSent(false);
  }, [pub?.round, pub?.phase, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const nextRound = useCallback(() => {
    timers.current.forEach((x) => clearTimeout(x));
    timers.current = [];
    setSent(false);
    setBets({});
    setUndo([]);
    setLit([]);
    setShown(0);
    setResult(null);
    setPhase('bet');
    setLeft(AUTO_SECONDS);
  }, []);

  // ---- otomatik mod: geri sayim, sonucta kendiliginden yeni tur
  useEffect(() => {
    if (!auto || phase !== 'bet') return;
    const id = window.setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => clearInterval(id);
  }, [auto, phase]);
  const spinRef = useRef(spin);
  spinRef.current = spin;
  useEffect(() => {
    if (!auto || phase !== 'bet' || left > 0) return;
    if (staked > 0) spinRef.current();
    else setLeft(AUTO_SECONDS);
  }, [auto, phase, left, staked]);
  useEffect(() => {
    if (!auto || phase !== 'result') return;
    const id = window.setTimeout(nextRound, 5000);
    return () => clearTimeout(id);
  }, [auto, phase, nextRound]);
  useEffect(() => setLeft(AUTO_SECONDS), [auto]);

  const refill = () => {
    setSaved((s) => ({ ...s, balance: START_BALANCE }));
    setToast(t('rulet.refilled'));
  };

  // ---- gorunum yardimcilari
  const litShown = lit.slice(0, shown);
  const litOf = (n: number) => litShown.find((l) => l.num === n);
  const winNum = phase === 'result' ? result?.number : undefined;
  const winKeys = useMemo(() => new Set(phase === 'result' && result ? result.bets.filter((b) => b.won).map((b) => b.key) : []), [phase, result]);
  const hoverSet = new Set(hover);
  const hov = (key: string) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === 'mouse' && setHover(SPOTS.get(key)?.nums ?? []),
    onPointerLeave: () => setHover([]),
  });
  const cls = (key: string) => `${winKeys.has(key) ? 'is-win' : ''}`;
  const chipOn = (key: string) => (bets[key] ? <Chip v={bets[key]!} /> : null);
  // tur sonucu kayda hemen yazilir ama top durana kadar gecmiste gosterilmez
  const allHist: Hist[] = pub ? pub.history.map((n) => ({ n })) : saved.history;
  const hist = pending ? allHist.slice(0, -1) : allHist;
  const recent = hist.slice(-14).reverse();
  const canRefill = !online && phase === 'bet' && staked === 0 && saved.balance < 25;

  return (
    <div className={`rl rl--${phase} ${online ? 'rl--online' : ''}`}>
      <header className="rl-bar">
        <button className="iconbtn" onClick={online && pub?.phase !== 'over' ? () => setLeaveAsk(true) : onExit} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <strong className="rl-bar__title">
          <Emo e="⚡" /> {t('games.rulet.name')}
          {pub && <small className="rl-round">{t('rulet.roundOf', { n: pub.round, total: pub.config.rounds })}</small>}
        </strong>
        {!online && <button className={`iconbtn rl-auto ${auto ? 'is-on' : ''}`} onClick={() => setAuto((a) => !a)} aria-pressed={auto} title={t('rulet.auto')}>
          <Emo e="⏳" />
        </button>}
        <button className="iconbtn" onClick={() => set({ sound: !settings.sound })} aria-label={t('rulet.sound')} aria-pressed={settings.sound}>
          <Emo e={settings.sound ? '🔔' : '🔕'} />
        </button>
        <button className="iconbtn" onClick={() => setModal('help')} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <section className="rl-top">
        <div className={`rl-wheel ${phase === 'spin' ? 'is-big' : ''}`}>
          <WheelSvg wheelRef={wheelRef} ballRef={ballRef} lit={litShown} />
          {phase === 'result' && result && (
            <span className={`rl-wheel__res rl-c--${colorOf(result.number)}`}>{result.number}</span>
          )}
        </div>
        <div className="rl-info">
          <div className="rl-info__row">
            <span>
              <small>{t('rulet.balance')}</small>
              <b>{fmt(phase === 'bet' ? available : shownBalance)}</b>
            </span>
            <span>
              <small>{t('rulet.bet')}</small>
              <b>{fmt(phase === 'bet' ? staked : (result?.staked ?? 0))}</b>
            </span>
          </div>
          <button className="rl-hist" onClick={() => setModal("stats")} disabled={pending} aria-label={t("rulet.stats")}>
            {recent.length === 0 && <small>{t('rulet.noHistory')}</small>}
            {recent.map((h, i) => (
              <span key={hist.length - i} className={`rl-hist__n rl-c--${colorOf(h.n)} ${h.m ? 'is-lit' : ''}`}>
                {h.n}
              </span>
            ))}
          </button>
          {online && pub ? (
            <ul className="rl-players">
              {pub.points.map((p, i) => (
                <li key={i} className={`${i === online.me ? 'is-me' : ''} ${pub.phase === 'bet' && pub.bets[i] !== null ? 'is-ready' : ''}`}>
                  <span>{i === online.me ? t('pisti.you') : online.names[i]}</span>
                  <b>{fmt(pending && pub.last ? p - (pub.last.seats[i]?.net ?? 0) : p)}</b>
                  {pub.phase === 'bet' && pub.bets[i] !== null && <i aria-label={t('rulet.ready')}>✓</i>}
                </li>
              ))}
            </ul>
          ) : (
            <small className="rl-info__note">{t('rulet.practice')}</small>
          )}
        </div>
      </section>

      <section className="rl-boardwrap">
        <div className="rl-board" style={{ '--gw': '18px' } as CSSProperties}>
          <div className="rl-corner" style={{ gridColumn: '1 / 3', gridRow: 1 }}>
            <Emo e="⚡" /> <span>{t('rulet.straightPays', { n: STRAIGHT_PAYS })}</span>
          </div>
          <button className={`rl-cell rl-cell--zero rl-c--green ${winNum === 0 ? 'is-hit' : ''} ${hoverSet.has(0) ? 'is-hover' : ''} ${cls('n:0')}`} style={{ gridColumn: '3 / 6', gridRow: 1 }} onClick={() => place('n:0')} {...hov('n:0')}>
            0{litOf(0) && <Bolt m={litOf(0)!.mult} n={0} />}
            {chipOn('n:0')}
          </button>
          {Array.from({ length: 36 }, (_, k) => k + 1).map((n) => {
            const L = litOf(n);
            return (
              <button
                key={n}
                className={`rl-cell rl-c--${colorOf(n)} ${winNum === n ? 'is-hit' : ''} ${L ? 'is-lit' : ''} ${hoverSet.has(n) ? 'is-hover' : ''} ${cls(`n:${n}`)}`}
                style={{ gridColumn: 3 + ((n - 1) % 3), gridRow: 2 + Math.floor((n - 1) / 3) }}
                onClick={() => place(`n:${n}`)}
                {...hov(`n:${n}`)}
              >
                <span className="rl-cell__n">{n}</span>
                {L && <Bolt m={L.mult} n={n} />}
                {chipOn(`n:${n}`)}
              </button>
            );
          })}
          {OUTSIDE.map((o) => (
            <button key={o.key} className={`rl-cell rl-cell--out rl-out--${o.key.replace(':', '')} ${hoverSet.size && SPOTS.get(o.key)!.nums.every((x) => hoverSet.has(x)) ? 'is-hover' : ''} ${cls(o.key)}`} style={{ gridColumn: o.col, gridRow: o.row }} onClick={() => place(o.key)} {...hov(o.key)}>
              <span className="rl-vert">{o.key === 'red' ? <i className="rl-dia rl-dia--red" /> : o.key === 'black' ? <i className="rl-dia rl-dia--black" /> : o.label === 'even' || o.label === 'odd' ? t(`rulet.${o.label}`) : o.label}</span>
              {chipOn(o.key)}
            </button>
          ))}
          {[1, 2, 3].map((c) => (
            <button key={c} className={`rl-cell rl-cell--out ${cls(`col:${c}`)}`} style={{ gridColumn: 2 + c, gridRow: 14 }} onClick={() => place(`col:${c}`)} {...hov(`col:${c}`)}>
              2:1
              {chipOn(`col:${c}`)}
            </button>
          ))}
          <div className="rl-hot" style={{ gridColumn: '3 / 7', gridRow: '1 / 14' }}>
            {HOTS.map((h) => (
              <button key={h.key} className={`rl-spot ${bets[h.key] ? 'has-bet' : ''} ${cls(h.key)}`} style={{ left: h.left, top: h.top }} onClick={() => place(h.key)} aria-label={SPOTS.get(h.key)!.nums.join('-')} {...hov(h.key)}>
                {chipOn(h.key)}
              </button>
            ))}
          </div>
        </div>
        {phase === 'strike' && shown > 0 && <div key={shown} className="rl-flash" aria-hidden="true" />}
        {phase === 'strike' && (
          <div className="rl-banner" role="status">
            <Emo e="⚡" /> {t('rulet.striking')}
          </div>
        )}
      </section>

      {phase === 'result' && result && <Summary result={result} lit={lit} fmt={fmt} onNext={online ? undefined : nextRound} auto={auto} />}

      <footer className="rl-foot">
        <div className="rl-chips" role="radiogroup" aria-label={t('rulet.chip')}>
          {CHIPS.map((v) => (
            <button key={v} role="radio" aria-checked={chip === v} className={`rl-chip rl-chip--${chipTone(v)} rl-chip--pick ${chip === v ? 'is-on' : ''}`} onClick={() => setChip(v)} disabled={!canBet}>
              {v}
            </button>
          ))}
        </div>
        <div className="rl-acts">
          <button className="btn btn--ghost" onClick={doUndo} disabled={!canBet || !undo.length}>
            ↶ {t('rulet.undo')}
          </button>
          <button className="btn btn--ghost" onClick={clear} disabled={!canBet || !staked}>
            ✕ {t('rulet.clear')}
          </button>
          <button className="btn btn--ghost" onClick={rebet} disabled={!canBet || !lastBets || staked > 0}>
            ⟳ {t('rulet.rebet')}
          </button>
          <button className="btn btn--ghost" onClick={double} disabled={!canBet || !staked}>
            ×2
          </button>
          {canRefill ? (
            <button className="btn btn--gold rl-spin" onClick={refill}>
              {t('rulet.refill')}
            </button>
          ) : online ? (
            <button className="btn btn--gold rl-spin" onClick={sendReady} disabled={!canBet}>
              {pending ? t('rulet.spinning') : phase === 'result' ? t('rulet.result') : ready ? t('rulet.waiting') : staked ? t('rulet.ready') : t('rulet.skip')}
              {phase === 'bet' && pub?.phase === 'bet' && secsLeft !== null && <small> · {secsLeft}</small>}
            </button>
          ) : (
            <button className="btn btn--gold rl-spin" onClick={spin} disabled={phase !== 'bet' || !staked}>
              {pending ? t('rulet.spinning') : t('rulet.spin')}
              {auto && phase === 'bet' && <small> · {left}</small>}
            </button>
          )}
        </div>
      </footer>

      {toast && (
        <div className="rl-toast" role="alert">
          {toast}
        </div>
      )}
      {modal === 'help' && <Help onClose={() => setModal(null)} />}
      {leaveAsk && (
        <Modal title={t('games.rulet.name')} onClose={() => setLeaveAsk(false)}>
          <p>{t('online.leaveText')}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setLeaveAsk(false)}>
              {t('common.cancel')}
            </button>
            <button className="btn btn--gold" onClick={onExit}>
              {t('common.back')}
            </button>
          </div>
        </Modal>
      )}
      {modal === 'stats' && <Stats hist={hist} best={saved.best} fmt={fmt} onClose={() => setModal(null)} onRefill={!online && phase === 'bet' && staked === 0 && saved.balance < START_BALANCE ? refill : undefined} />}
    </div>
  );
}

function Bolt({ m, n }: { m: number; n: number }) {
  return (
    <span className="rl-bolt">
      <img src={`/rulet/bolt${(n % 2) + 1}.webp`} alt="" draggable={false} />
      <b>×{m}</b>
    </span>
  );
}

function Summary({ result, lit, fmt, onNext, auto }: { result: RoundResult; lit: Lightning[]; fmt: (n: number) => string; onNext?: () => void; auto: boolean }) {
  const { t } = useTranslation();
  const won = result.bets.filter((b) => b.won);
  const strike = lit.find((l) => l.num === result.number);
  const label = (key: string) => {
    const s = SPOTS.get(key)!;
    if (s.kind === 'straight') return String(s.nums[0]);
    if (s.kind === 'dozen') return `${s.nums[0]}-${s.nums[s.nums.length - 1]}`;
    if (s.kind === 'column') return t('rulet.column', { n: key.slice(4) });
    if (s.kind === 'even') return key === 'low' ? '1-18' : key === 'high' ? '19-36' : t(`rulet.${key}`);
    return `${t(`rulet.kind.${s.kind}`)} ${s.nums.join('-')}`;
  };
  return (
    <div className={`rl-sum ${result.net > 0 ? 'is-won' : ''}`} role="dialog" aria-label={t('rulet.result')}>
      <div className="rl-sum__head">
        <span className={`rl-sum__num rl-c--${colorOf(result.number)}`}>{result.number}</span>
        <div>
          <strong>{result.net > 0 ? t('rulet.youWon', { n: fmt(result.net) }) : result.returned > 0 ? t('rulet.partial', { n: fmt(result.returned) }) : t('rulet.noWin')}</strong>
          {strike && (
            <small className="rl-sum__strike">
              <Emo e="⚡" /> {t('rulet.strikeHit', { n: result.number, m: strike.mult })}
            </small>
          )}
        </div>
      </div>
      {won.length > 0 && (
        <ul className="rl-sum__list">
          {won.map((b) => (
            <li key={b.key} className={b.lightning ? 'is-lit' : ''}>
              <span>{label(b.key)}</span>
              <span>
                {fmt(b.stake)} × {b.pays}:1{b.lightning && ' ⚡'}
              </span>
              <b>+{fmt(b.returned)}</b>
            </li>
          ))}
        </ul>
      )}
      <p className="rl-sum__tot">
        {t('rulet.totals', { staked: fmt(result.staked), returned: fmt(result.returned) })} · <b className={result.net >= 0 ? 'is-pos' : 'is-neg'}>{result.net >= 0 ? '+' : ''}{fmt(result.net)}</b>
      </p>
      {onNext ? (
        <button className="btn btn--gold" onClick={onNext}>
          {t('rulet.next')}
          {auto && <small> · {t('rulet.autoNext')}</small>}
        </button>
      ) : (
        <small className="field__hint">{t('rulet.nextSoon')}</small>
      )}
    </div>
  );
}

function Help({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const rules = t('rulet.rules', { returnObjects: true }) as string[];
  const pays = t('rulet.paysList', { returnObjects: true }) as string[];
  return (
    <Modal title={t('rulet.rulesTitle')} onClose={onClose}>
      <ol className="rl-rules">
        {rules.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ol>
      <h3 className="rl-rules__h">{t('rulet.paysTitle')}</h3>
      <ul className="rl-pays">
        {pays.map((p, i) => {
          const [a, b] = p.split('|');
          return (
            <li key={i}>
              <span>{a}</span>
              <b>{b}</b>
            </li>
          );
        })}
      </ul>
      <div className="modal__actions">
        <button className="btn btn--gold" onClick={onClose}>
          {t('common.close')}
        </button>
      </div>
    </Modal>
  );
}

function Stats({ hist, best, fmt, onClose, onRefill }: { hist: Hist[]; best: number; fmt: (n: number) => string; onClose: () => void; onRefill?: () => void }) {
  const { t } = useTranslation();
  const last = hist.slice(-100);
  const counts = Array.from({ length: 37 }, (_, n) => ({ n, c: last.filter((h) => h.n === n).length }));
  const hot = [...counts].sort((a, b) => b.c - a.c || a.n - b.n).slice(0, 5);
  const cold = [...counts].sort((a, b) => a.c - b.c || a.n - b.n).slice(0, 5);
  const pct = (f: (n: number) => boolean) => (last.length ? Math.round((last.filter((h) => f(h.n)).length / last.length) * 100) : 0);
  const strikes = hist.filter((h) => h.m).slice(-8).reverse();
  return (
    <Modal title={t('rulet.stats')} onClose={onClose}>
      <p className="field__hint">{t('rulet.statsNote', { n: last.length })}</p>
      <div className="rl-stats">
        <div className="rl-stats__bar">
          <span className="rl-c--red" style={{ flex: pct((n) => colorOf(n) === 'red') || 1 }}>{pct((n) => colorOf(n) === 'red')}%</span>
          <span className="rl-c--green" style={{ flex: pct((n) => n === 0) || 0.3 }}>{pct((n) => n === 0)}%</span>
          <span className="rl-c--black" style={{ flex: pct((n) => colorOf(n) === 'black') || 1 }}>{pct((n) => colorOf(n) === 'black')}%</span>
        </div>
        <p>
          <Emo e="🔥" /> {t('rulet.hot')}:{' '}
          {hot.map((h) => (
            <span key={h.n} className={`rl-hist__n rl-c--${colorOf(h.n)}`} title={`${h.c}`}>
              {h.n}
            </span>
          ))}
        </p>
        <p>
          <Emo e="💧" /> {t('rulet.cold')}:{' '}
          {cold.map((h) => (
            <span key={h.n} className={`rl-hist__n rl-c--${colorOf(h.n)}`} title={`${h.c}`}>
              {h.n}
            </span>
          ))}
        </p>
        <p>
          {t('rulet.oddEven')}: {pct((n) => n > 0 && n % 2 === 1)}% / {pct((n) => n > 0 && n % 2 === 0)}% · 1-18 / 19-36: {pct((n) => n >= 1 && n <= 18)}% / {pct((n) => n >= 19)}%
        </p>
        <p>
          <Emo e="⚡" /> {t('rulet.strikesWon')}:{' '}
          {strikes.length === 0 ? '—' : strikes.map((h, i) => (
            <span key={i} className="rl-strikechip">
              {h.n} ×{h.m}
            </span>
          ))}
        </p>
        <p>
          <Emo e="🏆" /> {t('rulet.best')}: <b>{best > 0 ? `+${fmt(best)}` : '—'}</b>
        </p>
      </div>
      <div className="modal__actions">
        {onRefill && (
          <button className="btn btn--ghost" onClick={() => { onRefill(); onClose(); }}>
            {t('rulet.refill')}
          </button>
        )}
        <button className="btn btn--gold" onClick={onClose}>
          {t('common.close')}
        </button>
      </div>
    </Modal>
  );
}
