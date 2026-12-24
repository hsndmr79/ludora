// Carpan Rulet ekrani (tek kisilik, cevrimdisi). Antrenman bakiyesiyle oynanir; hesaptaki gercek ciplere dokunmaz.
// Tur akisi: bahis -> simsek cakmasi -> cark donusu -> odeme ve ozet -> yeni tur.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSpectating } from '../../online/spectating';
import { cryptoRng } from '../cards';
import { colorOf, drawLightning, settle, spinNumber, SPOTS, totalOf, WHEEL, type Bets, type Lightning, type RoundResult } from './engine';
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
/** Sure bitmeden bu kadar saniye kala, masadaki cipler kendiliginden gonderilir. */
const AUTO_SEND_AT = 2;
/** Sonuc en az bu kadar ekranda kalir (ms). */
const RESULT_MS = 4500;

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
// Yatay masa: solda 0, sonra 12 sutun x 3 satir (ustte 3-6-9...), en sagda 2:1; altta duzineler ve dis bahisler.
const colOfN = (n: number) => Math.floor((n - 1) / 3); // 0..11
const rowOfN = (n: number) => 2 - ((n - 1) % 3); // 0 = ust satir
/** Sicak nokta katmani 0 sutunu + 12 sayi sutununu kaplar (13 esit sutun, 3 satir). */
const xAt = (c: number) => `${(c / 13) * 100}%`;
const yAt = (r: number) => `${(r / 3) * 100}%`;

interface Hot {
  key: string;
  left: string;
  top: string;
}
function hotspots(): Hot[] {
  const out: Hot[] = [];
  const add = (key: string, c: number, r: number) => out.push({ key, left: xAt(c), top: yAt(r) });
  for (let n = 1; n <= 36; n++) {
    const c = colOfN(n) + 1;
    const r = rowOfN(n);
    if (n % 3 !== 0) add(`s:${n}-${n + 1}`, c + 0.5, r);
    if (n + 3 <= 36) add(`s:${n}-${n + 3}`, c + 1, r + 0.5);
    if (n % 3 !== 0 && n + 4 <= 36) add(`c:${n}`, c + 1, r);
  }
  for (const n of [1, 2, 3]) add(`s:0-${n}`, 1, rowOfN(n) + 0.5);
  add('st:0-1-2', 1, 2);
  add('st:0-2-3', 1, 1);
  add('c:0', 1, 3);
  for (let k = 0; k < 12; k++) add(`st:${k}`, k + 1.5, 3);
  for (let k = 0; k < 11; k++) add(`l:${k}`, k + 2, 3);
  return out;
}
const HOTS = hotspots();

const OUTSIDE: { key: string; col: string; row: number; label: string }[] = [
  { key: 'dz:1', col: '2 / span 4', row: 4, label: '1-12' },
  { key: 'dz:2', col: '6 / span 4', row: 4, label: '13-24' },
  { key: 'dz:3', col: '10 / span 4', row: 4, label: '25-36' },
  { key: 'low', col: '2 / span 2', row: 5, label: '1-18' },
  { key: 'even', col: '4 / span 2', row: 5, label: 'even' },
  { key: 'red', col: '6 / span 2', row: 5, label: 'red' },
  { key: 'black', col: '8 / span 2', row: 5, label: 'black' },
  { key: 'odd', col: '10 / span 2', row: 5, label: 'odd' },
  { key: 'high', col: '12 / span 2', row: 5, label: '19-36' },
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
  const resultAt = useRef(0);
  const secsLeft = online?.deadline ? Math.max(0, Math.ceil((online.deadline - now) / 1000)) : null;

  const wheelRef = useRef<SVGGElement>(null);
  const ballRef = useRef<SVGGElement>(null);
  const wheelAng = useRef(0);
  const raf = useRef(0);
  const timers = useRef<number[]>([]);
  const flash = useRef(0);

  useEffect(() => {
    if (!online) localStorage.setItem(STORE, JSON.stringify(saved));
  }, [saved, online]);
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      timers.current.forEach((x) => clearTimeout(x));
      clearTimeout(flash.current);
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
    // Dokunulan bahsin kapsadigi sayilar kisa sure parlar: parmak nereye geldi belli olsun
    setHover(SPOTS.get(key)?.nums ?? []);
    window.clearTimeout(flash.current);
    flash.current = window.setTimeout(() => setHover([]), 700);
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
          resultAt.current = Date.now();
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
  // Sure bitiyor ve cipler hala gonderilmedi: bahis bosa gitmesin
  const myClock = !!(pub && online && pub.phase === 'bet' && pub.bets.findIndex((b) => b === null) === online.me);
  useEffect(() => {
    if (!myClock || !canBet || !staked || secsLeft === null || secsLeft > AUTO_SEND_AT) return;
    setToast(t('rulet.autoSent'));
    void sendReady();
  }, [myClock, canBet, staked, secsLeft]); // eslint-disable-line react-hooks/exhaustive-deps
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
      const id = window.setTimeout(() => nextRound(), Math.max(1200, RESULT_MS - (Date.now() - resultAt.current)));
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

  const over = pub?.phase === 'over' && !pending;
  // Cark ve sonuc sag tarafta buyur; masa daralir ama hep gorunur
  const wide = over || phase !== 'bet';
  const pointsOf = (i: number) => (pub ? (pending && pub.last ? pub.points[i]! - (pub.last.seats[i]?.net ?? 0) : pub.points[i]!) : 0);
  const watching = useSpectating();
  const nameOf = (i: number) => (online ? (i === online.me && !watching ? t('pisti.you') : online.names[i]!) : '');
  const betting = pub?.phase === 'bet' && phase === 'bet';
  const isReady = (i: number) => !!pub && (pub.bets[i] !== null || (i === online?.me && sent));
  const waitFor = pub && betting ? pub.points.map((_, i) => i).filter((i) => !isReady(i) && i !== online?.me) : [];
  const lead = pub ? Math.max(...pub.points.map((_, i) => pointsOf(i))) : 0;
  const showLead = !!pub && pub.points.some((_, i) => pointsOf(i) !== lead);
  const num = (n: number) => {
    const L = litOf(n);
    return (
      <button
        key={n}
        className={`rl-cell rl-c--${colorOf(n)} ${n === 0 ? 'rl-cell--zero' : ''} ${winNum === n ? 'is-hit' : ''} ${L ? 'is-lit' : ''} ${hoverSet.has(n) ? 'is-hover' : ''} ${cls(`n:${n}`)}`}
        style={n === 0 ? { gridColumn: 1, gridRow: '1 / 4' } : { gridColumn: 2 + colOfN(n), gridRow: 1 + rowOfN(n) }}
        onClick={() => place(`n:${n}`)}
        {...hov(`n:${n}`)}
      >
        <span className="rl-cell__n">{n}</span>
        {L && <Bolt m={L.mult} n={n} />}
        {chipOn(`n:${n}`)}
      </button>
    );
  };

  return (
    <div className={`rl rl--${phase} ${wide ? 'is-wide' : ''} ${online ? 'rl--online' : ''}`}>
      <header className="rl-bar">
        <button className="iconbtn" onClick={online && pub?.phase !== 'over' ? () => setLeaveAsk(true) : onExit} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {online && pub ? (
          <ul className="rl-players">
            {pub.points.map((_, i) => (
              <li key={i} className={`${i === online.me ? 'is-me' : ''} ${betting && isReady(i) ? 'is-ready' : ''}`}>
                <span>
                  {showLead && pointsOf(i) === lead && <Emo e="👑" />} {nameOf(i)} {online.bots[i] && <em className="botbadge">{t('common.bot')}</em>}
                </span>
                <b>
                  {fmt(pointsOf(i))}
                  {betting && <i aria-label={isReady(i) ? t('rulet.ready') : t('rulet.waiting')}>{isReady(i) ? '✓' : '…'}</i>}
                </b>
              </li>
            ))}
          </ul>
        ) : (
          <strong className="rl-bar__title">
            <Emo e="⚡" /> {t('games.rulet.name')}
          </strong>
        )}
        {pub && (
          <div className="rl-round">
            <small>{t('rulet.roundOf', { n: pub.round, total: pub.config.rounds })}</small>
            {betting && secsLeft !== null && <b className={secsLeft <= 10 ? 'is-hurry' : ''}>{secsLeft}</b>}
          </div>
        )}
        {!online && (
          <button className={`iconbtn rl-auto ${auto ? 'is-on' : ''}`} onClick={() => setAuto((a) => !a)} aria-pressed={auto} title={t('rulet.auto')}>
            <Emo e="⏳" />
          </button>
        )}
        <button className="iconbtn" onClick={() => set({ sound: !settings.sound })} aria-label={t('rulet.sound')} aria-pressed={settings.sound}>
          <Emo e={settings.sound ? '🔔' : '🔕'} />
        </button>
        <button className="iconbtn" onClick={() => setModal('help')} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <section className="rl-boardwrap">
        <div className="rl-board">
          {Array.from({ length: 37 }, (_, n) => num(n))}
          {OUTSIDE.map((o) => (
            <button key={o.key} className={`rl-cell rl-cell--out rl-out--${o.key.replace(':', '')} ${cls(o.key)}`} style={{ gridColumn: o.col, gridRow: o.row }} onClick={() => place(o.key)} aria-label={o.key === 'red' || o.key === 'black' ? t(`rulet.${o.key}`) : undefined} {...hov(o.key)}>
              {o.key === 'red' || o.key === 'black' ? <i className={`rl-dia rl-dia--${o.key}`} /> : <span>{o.label === 'even' || o.label === 'odd' ? t(`rulet.${o.label}`) : o.label}</span>}
              {chipOn(o.key)}
            </button>
          ))}
          {[1, 2, 3].map((c) => (
            <button key={c} className={`rl-cell rl-cell--out ${cls(`col:${c}`)}`} style={{ gridColumn: 14, gridRow: 4 - c }} onClick={() => place(`col:${c}`)} {...hov(`col:${c}`)}>
              <span>2:1</span>
              {chipOn(`col:${c}`)}
            </button>
          ))}
          <div className="rl-hot">
            {HOTS.map((h) => (
              <button key={h.key} className={`rl-spot ${bets[h.key] ? 'has-bet' : ''} ${cls(h.key)}`} style={{ left: h.left, top: h.top }} onClick={() => place(h.key)} aria-label={SPOTS.get(h.key)!.nums.join('-')} {...hov(h.key)}>
                {chipOn(h.key)}
              </button>
            ))}
          </div>
        </div>
        {phase === 'strike' && shown > 0 && <div key={shown} className="rl-flash" aria-hidden="true" />}
        {toast && (
          <div className="rl-toast" role="alert">
            {toast}
          </div>
        )}
      </section>

      {/* Sag taraf: bahiste kucuk cark ve son sayilar; turda buyuk cark; sonra sonuc */}
      <aside className="rl-side">
        {pending && (
          <div className="rl-zap" role="status">
            <strong>
              <Emo e="⚡" /> {t('rulet.striking')}
            </strong>
            <span>
              {lit.map((l, k) => (
                <i key={l.num} className={`rl-c--${colorOf(l.num)} ${k < shown ? '' : 'is-off'}`}>
                  {l.num} <b>×{l.mult}</b>
                </i>
              ))}
            </span>
          </div>
        )}
        <div className="rl-wheel" hidden={over || phase === 'result'}>
          <WheelSvg wheelRef={wheelRef} ballRef={ballRef} lit={litShown} />
        </div>
        {over && pub ? (
          <Final order={pub.points.map((p, i) => ({ i, p })).sort((a, b) => b.p - a.p)} me={online!.me} nameOf={nameOf} fmt={fmt} />
        ) : phase === 'result' && result ? (
          <Summary
            result={result}
            lit={lit}
            fmt={fmt}
            onNext={online ? undefined : nextRound}
            auto={auto}
            others={online && pub?.last ? pub.last.seats.map((x, i) => ({ i, name: nameOf(i), net: x.net, staked: x.staked })).filter((x) => x.i !== online.me) : []}
          />
        ) : null}
        {!wide && (
          <>
            <button className="rl-hist" onClick={() => setModal('stats')} aria-label={t('rulet.stats')}>
              {recent.length === 0 && <small>{t('rulet.noHistory')}</small>}
              {recent.map((h, i) => (
                <span key={hist.length - i} className={`rl-hist__n rl-c--${colorOf(h.n)} ${h.m ? 'is-lit' : ''}`}>
                  {h.n}
                </span>
              ))}
            </button>
            <dl className="rl-money">
              <div>
                <dt>{t(online ? 'rulet.points' : 'rulet.balance')}</dt>
                <dd>{fmt(available)}</dd>
              </div>
              <div>
                <dt>{t('rulet.bet')}</dt>
                <dd>{fmt(staked)}</dd>
              </div>
            </dl>
          </>
        )}
      </aside>

      <footer className="rl-foot">
        <div className="rl-chips" role="radiogroup" aria-label={t('rulet.chip')}>
          {CHIPS.map((v) => (
            <button key={v} role="radio" aria-checked={chip === v} className={`rl-chip rl-chip--${chipTone(v)} rl-chip--pick ${chip === v ? 'is-on' : ''}`} onClick={() => setChip(v)} disabled={!canBet}>
              {v}
            </button>
          ))}
        </div>
        <div className="rl-acts">
          {(
            [
              ['↶', t('rulet.undo'), doUndo, !canBet || !undo.length],
              ['✕', t('rulet.clear'), clear, !canBet || !staked],
              ['⟳', t('rulet.rebet'), rebet, !canBet || !lastBets || staked > 0],
              ['×2', '', double, !canBet || !staked],
            ] as const
          ).map(([icon, label, act, off]) => (
            <button key={icon} className="btn btn--ghost rl-act" onClick={act} disabled={off} aria-label={label || icon}>
              <b>{icon}</b>
              {label && <small>{label}</small>}
            </button>
          ))}
        </div>
        {canRefill ? (
          <button className="btn btn--gold rl-spin" onClick={refill}>
            {t('rulet.refill')}
          </button>
        ) : online ? (
          <button className={`btn btn--gold rl-spin ${canBet && !staked ? 'is-skip' : ''}`} onClick={sendReady} disabled={!canBet}>
            {over
              ? t('rulet.final')
              : pending
                ? t('rulet.spinning')
                : phase === 'result'
                  ? t('rulet.nextSoon')
                  : ready
                    ? waitFor.length
                      ? t('rulet.waitingFor', { name: waitFor.length > 2 ? `${nameOf(waitFor[0]!)} +${waitFor.length - 1}` : waitFor.map(nameOf).join(', ') })
                      : t('rulet.waiting')
                    : staked
                      ? t('rulet.ready')
                      : t('rulet.skip')}
          </button>
        ) : (
          <button className="btn btn--gold rl-spin" onClick={spin} disabled={phase !== 'bet' || !staked}>
            {pending ? t('rulet.spinning') : t('rulet.spin')}
            {auto && phase === 'bet' && <small> · {left}</small>}
          </button>
        )}
      </footer>

      {modal === 'help' && <Help online={!!online} onClose={() => setModal(null)} />}
      {leaveAsk && (
        <Modal title={t('pisti.leaveTitle')} onClose={() => setLeaveAsk(false)}>
          {!watching && <p>{t(online?.names.length === 2 ? 'online.leaveDuel' : 'online.leaveText')}</p>}
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setLeaveAsk(false)}>
              {t('common.cancel')}
            </button>
            <button className="btn" onClick={onExit}>
              {t('pisti.leave')}
            </button>
          </div>
        </Modal>
      )}
      {modal === 'stats' && <Stats hist={hist} online={!!online} best={saved.best} fmt={fmt} onClose={() => setModal(null)} onRefill={!online && phase === 'bet' && staked === 0 && saved.balance < START_BALANCE ? refill : undefined} />}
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

/** Oyun bitti: puan sirasi */
function Final({ order, me, nameOf, fmt }: { order: { i: number; p: number }[]; me: number; nameOf: (i: number) => string; fmt: (n: number) => string }) {
  const { t } = useTranslation();
  return (
    <div className="rl-sum rl-final">
      <strong>{t('rulet.final')}</strong>
      <ol>
        {order.map(({ i, p }) => (
          <li key={i} className={i === me ? 'is-me' : ''}>
            <i>{order.findIndex((o) => o.p === p) + 1}</i>
            <span>{nameOf(i)}</span>
            <b>{fmt(p)}</b>
          </li>
        ))}
      </ol>
    </div>
  );
}

interface OtherResult {
  i: number;
  name: string;
  net: number;
  staked: number;
}

function Summary({ result, lit, fmt, onNext, auto, others }: { others: OtherResult[]; result: RoundResult; lit: Lightning[]; fmt: (n: number) => string; onNext?: () => void; auto: boolean }) {
  const { t } = useTranslation();
  const won = result.bets.filter((b) => b.won);
  const signed = (n: number) => `${n > 0 ? '+' : ''}${fmt(n)}`;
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
      {result.staked > 0 && (
        <p className="rl-sum__tot">
          {t('rulet.totals', { staked: fmt(result.staked), returned: fmt(result.returned) })} · <b className={result.net >= 0 ? 'is-pos' : 'is-neg'}>{signed(result.net)}</b>
        </p>
      )}
      {others.length > 0 && (
        <ul className="rl-sum__others">
          {others.map((o) => (
            <li key={o.i}>
              <span>{o.name}</span>
              <b className={o.net > 0 ? 'is-pos' : o.net < 0 ? 'is-neg' : ''}>{o.staked ? signed(o.net) : '–'}</b>
            </li>
          ))}
        </ul>
      )}
      {onNext && (
        <button className="btn btn--gold" onClick={onNext}>
          {t('rulet.next')}
          {auto && <small> · {t('rulet.autoNext')}</small>}
        </button>
      )}
    </div>
  );
}

function Help({ onClose, online }: { onClose: () => void; online: boolean }) {
  const { t } = useTranslation();
  const rules = [...(t('rulet.rules', { returnObjects: true }) as string[])];
  if (online) {
    // Cevrimici masada cark dugmesi ve antrenman bakiyesi yok
    rules[1] = t('rulet.ruleReady');
    rules[rules.length - 1] = t('rulet.rulePoints');
  }
  const pays = t('rulet.paysList', { returnObjects: true }) as string[];
  return (
    <Modal title={t('rulet.rulesTitle')} onClose={onClose}>
      <ul className="rules">
        {rules.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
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

function Stats({ hist, best, online, fmt, onClose, onRefill }: { online: boolean; hist: Hist[]; best: number; fmt: (n: number) => string; onClose: () => void; onRefill?: () => void }) {
  const { t } = useTranslation();
  const last = hist.slice(-100);
  const counts = Array.from({ length: 37 }, (_, n) => ({ n, c: last.filter((h) => h.n === n).length }));
  const hot = counts.filter((x) => x.c > 0).sort((a, b) => b.c - a.c || a.n - b.n).slice(0, 5);
  // Az turda "soguk" bir sey soylemez: hemen hic bir sayi gelmemistir
  const cold = last.length < 20 ? [] : counts.filter((x) => !hot.includes(x)).sort((a, b) => a.c - b.c || a.n - b.n).slice(0, 5);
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
        {cold.length > 0 && (
          <p>
            <Emo e="💧" /> {t('rulet.cold')}:{' '}
            {cold.map((h) => (
              <span key={h.n} className={`rl-hist__n rl-c--${colorOf(h.n)}`} title={`${h.c}`}>
                {h.n}
              </span>
            ))}
          </p>
        )}
        <p>
          {t('rulet.oddEven')}: {pct((n) => n > 0 && n % 2 === 1)}% / {pct((n) => n > 0 && n % 2 === 0)}% · 1-18 / 19-36: {pct((n) => n >= 1 && n <= 18)}% / {pct((n) => n >= 19)}%
        </p>
        {!online && (
          <>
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
          </>
        )}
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
