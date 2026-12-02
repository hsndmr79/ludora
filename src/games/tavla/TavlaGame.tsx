import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng } from '../cards';
import { Modal } from '../../ui/Modal';
import { legalMoves, move, newMatch, nextGame, pipCount, roll, type Move, type Player, type TavlaConfig, type TavlaState } from './engine';
import { chooseSequence } from './bot';
import './tavla.css';

/* ---------- Tahta geometrisi (yatay koordinatlar; dikey ekranda 90 derece dondurulur) ---------- */
const W = 1000;
const H = 620;
const L0 = 24; // oyun alani sol
const BAR_L = 440;
const BAR_R = 480;
const R0 = 896; // oyun alani sag
const TOP = 24;
const BOT = 596;
const PW = (BAR_L - L0) / 6; // hane genisligi
const R = 30; // pul yaricapi
const TRI = 250; // ucgen yuksekligi
const TRAY_X = 948;

const ME: Player = 0;
const BOT_P: Player = 1;

function pointX(i: number): number {
  if (i <= 5) return R0 - (i + 0.5) * PW;
  if (i <= 11) return BAR_L - (i - 6 + 0.5) * PW;
  if (i <= 17) return L0 + (i - 12 + 0.5) * PW;
  return BAR_R + (i - 18 + 0.5) * PW;
}
const isTop = (i: number) => i >= 12;

type Loc = number | 'bar' | 'off';

function checkerXY(loc: Loc, k: number, p: Player): [number, number] {
  if (loc === 'bar') {
    const kk = Math.min(k, 3);
    return p === 0 ? [(BAR_L + BAR_R) / 2, H / 2 + 50 + kk * 26] : [(BAR_L + BAR_R) / 2, H / 2 - 50 - kk * 26];
  }
  if (loc === 'off') return p === 0 ? [TRAY_X, BOT - 12 - k * 15] : [TRAY_X, TOP + 12 + k * 15];
  const kk = Math.min(k, 4);
  const x = pointX(loc);
  return isTop(loc) ? [x, TOP + R + kk * 2 * R] : [x, BOT - R - kk * 2 * R];
}

/** Her pul icin kalici kimlik: hareketler animasyonlu gorunsun diye. */
type Assign = Map<string, string[]>; // "p:loc" -> pul kimlikleri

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
    // Fazlalari havuza al
    for (const loc of keys) {
      const ids = (prev.get(`${p}:${loc}`) ?? []).slice();
      const want = counts.get(loc) ?? 0;
      while (ids.length > want) pool.push(ids.pop()!);
      next.set(`${p}:${loc}`, ids);
    }
    // Eksikleri havuzdan doldur
    for (const loc of keys) {
      const ids = next.get(`${p}:${loc}`)!;
      const want = counts.get(loc) ?? 0;
      while (ids.length < want) ids.push(pool.pop() ?? `${p}-x${Math.random()}`);
    }
  }
  return next;
}

function useLandscape() {
  const get = () => typeof window !== 'undefined' && window.innerWidth > window.innerHeight;
  const [land, setLand] = useState(get);
  useEffect(() => {
    const on = () => setLand(get());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return land;
}

interface Props {
  config: TavlaConfig;
  onExit: () => void;
}

export default function TavlaGame({ config, onExit }: Props) {
  const { t } = useTranslation();
  const land = useLandscape();
  const [state, setState] = useState<TavlaState>(() => newMatch(config, cryptoRng));
  const [selected, setSelected] = useState<Loc | null>(null);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [hideHint, setHideHint] = useState(false);
  const [rollKey, setRollKey] = useState(0);
  const undo = useRef<TavlaState[]>([]);
  const botPlan = useRef<Move[] | null>(null);
  const toastKey = useRef(0);
  const assignRef = useRef<Assign | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Kalici pul kimlikleri
  const assign = useMemo(() => {
    const a = reconcile(assignRef.current, state);
    assignRef.current = a;
    return a;
  }, [state]);

  useEffect(() => {
    const id = window.setTimeout(() => setHideHint(true), 5000);
    return () => window.clearTimeout(id);
  }, []);

  const say = useCallback((text: string) => setToast({ key: ++toastKey.current, text }), []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast((x) => (x?.key === toast.key ? null : x)), 2200);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Acilis zari mesaji
  useEffect(() => {
    if (!state.opening) return;
    const [a, b] = state.opening;
    setRollKey((k) => k + 1);
    say(t('tavla.opening', { me: a, bot: b, who: state.turn === ME ? t('tavla.you') : t('tavla.bot') }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.gameNo]);

  const update = useCallback(
    (next: TavlaState) => {
      const prev = stateRef.current;
      stateRef.current = next;
      setState(next);
      if (next.passed !== null && next.passed !== prev.passed) {
        say(next.passed === ME ? t('tavla.youPass') : t('tavla.botPass'));
      }
    },
    [say, t],
  );

  // Bot
  useEffect(() => {
    if (state.turn !== BOT_P) {
      botPlan.current = null;
      return;
    }
    if (state.phase === 'rolling') {
      botPlan.current = null;
      const id = window.setTimeout(() => {
        setRollKey((k) => k + 1);
        update(roll(stateRef.current, cryptoRng));
      }, 750);
      return () => window.clearTimeout(id);
    }
    if (state.phase === 'moving') {
      if (!botPlan.current || botPlan.current.length === 0) botPlan.current = chooseSequence(state, cryptoRng, 'normal');
      const m = botPlan.current.shift();
      if (!m) return;
      const id = window.setTimeout(() => update(move(stateRef.current, m)), state.movesThisTurn.length === 0 ? 900 : 650);
      return () => window.clearTimeout(id);
    }
  }, [state, update]);

  const myTurn = state.turn === ME && state.phase === 'moving';
  const legal = useMemo(() => (state.turn === ME ? legalMoves(state) : []), [state]);
  const sources = useMemo(() => new Set(legal.map((m) => String(m.from))), [legal]);
  const targets = useMemo(() => (selected === null ? [] : legal.filter((m) => m.from === selected)), [legal, selected]);

  // Turum basladiginda geri al yigini sifirla
  useEffect(() => {
    if (state.turn !== ME || state.phase !== 'moving') undo.current = [];
  }, [state.turn, state.phase]);

  const doRoll = () => {
    if (state.turn !== ME || state.phase !== 'rolling') return;
    setRollKey((k) => k + 1);
    undo.current = [];
    update(roll(state, cryptoRng));
  };

  const doMove = (m: Move) => {
    undo.current.push(state);
    setSelected(null);
    update(move(state, m));
  };

  const doUndo = () => {
    const prev = undo.current.pop();
    if (!prev) return;
    setSelected(null);
    update(prev);
  };

  const tapLoc = (loc: Loc) => {
    if (!myTurn) return;
    if (selected !== null) {
      const m = targets.find((x) => x.to === loc);
      if (m) return doMove(m);
    }
    if (loc !== 'off' && sources.has(String(loc))) {
      // tek hedef varsa yine de once sec; ikinci dokunusta oyna
      setSelected(selected === loc ? null : loc);
      return;
    }
    setSelected(null);
  };

  const map = useCallback((x: number, y: number): [number, number] => (land ? [x, y] : [H - y, x]), [land]);
  const vbW = land ? W : H;
  const vbH = land ? H : W;

  const pips: [number, number] = [pipCount(state, 0), pipCount(state, 1)];
  const usedDice = state.rolled.length === 2 && state.rolled[0] === state.rolled[1] ? 4 - state.dice.length : null;

  // Zarlarin gosterimi: kullanilanlar soluk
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
  const showEnd = (state.phase === 'gameOver' || state.phase === 'matchOver') && result;

  return (
    <div className={`tavla ${land ? 'tavla--land' : 'tavla--port'}`}>
      <header className="gbar">
        <button className="iconbtn" onClick={() => setConfirmExit(true)} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="gbar__scores">
          <div className="scorechip scorechip--me">
            <span className="scorechip__name">{t('tavla.you')}</span>
            <span className="scorechip__val">{state.score[0]}</span>
          </div>
          <div className="scorechip">
            <span className="scorechip__name">{t('tavla.bot')}</span>
            <span className="scorechip__val">{state.score[1]}</span>
          </div>
          <div className="gbar__target">{t('tavla.matchTo', { n: config.matchLength })}</div>
        </div>
        <button className="iconbtn" onClick={() => setShowHelp(true)} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <div className={`tplate tplate--opp ${state.turn === BOT_P ? 'tplate--active' : ''}`}>
        <span className={`avatar avatar--dark ${state.turn === BOT_P ? 'avatar--turn' : ''}`}>{t('tavla.bot').slice(0, 1)}</span>
        <span className="tplate__name">
          {t('tavla.botName')} <em className="botbadge">{t('common.bot')}</em>
        </span>
        <span className="tplate__pip">
          {t('tavla.pip')}: {pips[1]}
        </span>
        <span className="tchip tchip--dark" aria-hidden="true" />
      </div>

      <section className="tboard-wrap">
        <svg className="tboard" viewBox={`0 0 ${vbW} ${vbH}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={t('games.tavla.name')}>
          <defs>
            <linearGradient id="tv-wood" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8a5530" />
              <stop offset="0.5" stopColor="#6d3f22" />
              <stop offset="1" stopColor="#59321a" />
            </linearGradient>
            <linearGradient id="tv-field" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3d2c1f" />
              <stop offset="0.5" stopColor="#4a3626" />
              <stop offset="1" stopColor="#3d2c1f" />
            </linearGradient>
            <linearGradient id="tv-light" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#dcc79f" />
              <stop offset="1" stopColor="#c3a97b" />
            </linearGradient>
            <linearGradient id="tv-dark" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#9a4b39" />
              <stop offset="1" stopColor="#7c3a2b" />
            </linearGradient>
            <radialGradient id="tv-c0" cx="0.38" cy="0.32" r="0.75">
              <stop offset="0" stopColor="#fffaf0" />
              <stop offset="0.6" stopColor="#eadbc0" />
              <stop offset="1" stopColor="#cdb791" />
            </radialGradient>
            <radialGradient id="tv-c1" cx="0.38" cy="0.32" r="0.75">
              <stop offset="0" stopColor="#8e3b30" />
              <stop offset="0.6" stopColor="#5e2219" />
              <stop offset="1" stopColor="#3f150f" />
            </radialGradient>
          </defs>

          {/* Tahta (yatay cizilir, dikeyde dondurulur) */}
          <g transform={land ? undefined : `translate(${H} 0) rotate(90)`}>
            <rect x="0" y="0" width={W} height={H} rx="22" fill="url(#tv-wood)" />
            <rect x="6" y="6" width={W - 12} height={H - 12} rx="18" fill="none" stroke="#a8713f" strokeOpacity="0.5" strokeWidth="2" />
            <rect x={L0} y={TOP} width={BAR_L - L0} height={BOT - TOP} rx="6" fill="url(#tv-field)" />
            <rect x={BAR_R} y={TOP} width={R0 - BAR_R} height={BOT - TOP} rx="6" fill="url(#tv-field)" />
            {/* Bar */}
            <rect x={BAR_L} y={TOP - 8} width={BAR_R - BAR_L} height={BOT - TOP + 16} fill="#5a331b" />
            <rect x={BAR_L + 4} y={TOP - 8} width={BAR_R - BAR_L - 8} height={BOT - TOP + 16} fill="none" stroke="#3a2010" strokeWidth="2" />
            {/* Toplama kutusu */}
            <rect x="906" y={TOP} width="84" height={(BOT - TOP) / 2 - 6} rx="8" fill="#3a2717" />
            <rect x="906" y={H / 2 + 6} width="84" height={(BOT - TOP) / 2 - 6} rx="8" fill="#3a2717" />
            {/* Haneler */}
            {Array.from({ length: 24 }, (_, i) => {
              const x = pointX(i);
              const top = isTop(i);
              const pts = top ? `${x - PW / 2 + 2},${TOP} ${x + PW / 2 - 2},${TOP} ${x},${TOP + TRI}` : `${x - PW / 2 + 2},${BOT} ${x + PW / 2 - 2},${BOT} ${x},${BOT - TRI}`;
              return <polygon key={i} points={pts} fill={i % 2 ? 'url(#tv-dark)' : 'url(#tv-light)'} opacity="0.95" />;
            })}
            {/* Hedef vurgulari */}
            {targets.map((m, idx) =>
              m.to === 'off' ? (
                <rect key={idx} className="tv-target" x="906" y={H / 2 + 6} width="84" height={(BOT - TOP) / 2 - 6} rx="8" />
              ) : (
                <polygon
                  key={idx}
                  className="tv-target"
                  points={
                    isTop(m.to)
                      ? `${pointX(m.to) - PW / 2 + 2},${TOP} ${pointX(m.to) + PW / 2 - 2},${TOP} ${pointX(m.to)},${TOP + TRI}`
                      : `${pointX(m.to) - PW / 2 + 2},${BOT} ${pointX(m.to) + PW / 2 - 2},${BOT} ${pointX(m.to)},${BOT - TRI}`
                  }
                />
              ),
            )}
            {/* Dokunma alanlari */}
            {Array.from({ length: 24 }, (_, i) => (
              <rect
                key={i}
                x={pointX(i) - PW / 2}
                y={isTop(i) ? TOP : BOT - TRI - 30}
                width={PW}
                height={TRI + 30}
                fill="transparent"
                onClick={() => tapLoc(i)}
                className="tv-hit"
              />
            ))}
            <rect x={BAR_L} y={TOP} width={BAR_R - BAR_L} height={BOT - TOP} fill="transparent" onClick={() => tapLoc('bar')} className="tv-hit" />
            <rect x="906" y={H / 2} width="84" height={BOT - H / 2} fill="transparent" onClick={() => tapLoc('off')} className="tv-hit" />
          </g>

          {/* Pullar (kalici kimlikle, animasyonlu) */}
          {([0, 1] as Player[]).map((p) =>
            [...assign.entries()]
              .filter(([k]) => k.startsWith(`${p}:`))
              .flatMap(([k, ids]) => {
                const locStr = k.slice(2);
                const loc: Loc = locStr === 'bar' || locStr === 'off' ? locStr : Number(locStr);
                return ids.map((id, idx) => {
                  const [x0, y0] = checkerXY(loc, idx, p);
                  const [x, y] = map(x0, y0);
                  const isOff = loc === 'off';
                  const flat = isOff ? (land ? 'scale(1, 0.24)' : 'scale(0.24, 1)') : '';
                  const isSrc = p === ME && myTurn && sources.has(String(loc)) && idx === ids.length - 1;
                  const isSel = p === ME && selected !== null && String(selected) === String(loc) && idx === ids.length - 1;
                  return (
                    <g
                      key={id}
                      className="tv-checker"
                      style={{ transform: `translate(${x}px, ${y}px) ${flat}`, pointerEvents: p === ME ? 'auto' : 'none' }}
                      onClick={() => p === ME && tapLoc(loc)}
                    >
                      <circle r={R} cy="3" fill="#000" opacity="0.35" />
                      <circle r={R} fill={`url(#tv-c${p})`} />
                      <circle r={R - 8} fill="none" stroke={p === 0 ? '#b99d6e' : '#2c0d08'} strokeWidth="2" opacity="0.7" />
                      <circle r={R - 16} fill="none" stroke={p === 0 ? '#fffaf0' : '#a0493c'} strokeWidth="1.2" opacity="0.6" />
                      {(isSrc || isSel) && <circle r={R + 4} fill="none" stroke="#f2795b" strokeWidth={isSel ? 6 : 4} className={isSel ? '' : 'tv-pulse'} />}
                    </g>
                  );
                });
              }),
          )}

          {/* 5'ten fazla pul olan hanelerde sayi */}
          {([0, 1] as Player[]).flatMap((p) =>
            [...assign.entries()]
              .filter(([k, ids]) => k.startsWith(`${p}:`) && ids.length > 5 && !k.endsWith('off') && !k.endsWith('bar'))
              .map(([k, ids]) => {
                const loc = Number(k.slice(2));
                const [x, y] = map(...checkerXY(loc, 4, p));
                return (
                  <text key={k} x={x} y={y + 9} textAnchor="middle" className={`tv-count tv-count--${p}`}>
                    {ids.length}
                  </text>
                );
              }),
          )}
        </svg>

        {!land && !hideHint && (
          <button className="trotate" onClick={() => setHideHint(true)} role="status">
            <span className="trotate__icon" aria-hidden="true">📱↻</span>
            {t('tavla.rotateHint')}
          </button>
        )}

        {toast && (
          <div key={toast.key} className="ttoast" role="status">
            {toast.text}
          </div>
        )}
      </section>

      <div className={`tplate tplate--me ${state.turn === ME ? 'tplate--active' : ''}`}>
        <span className={`avatar ${state.turn === ME ? 'avatar--turn' : ''}`}>{t('tavla.you').slice(0, 1)}</span>
        <span className="tplate__name">{t('tavla.you')}</span>
        <span className="tplate__pip">
          {t('tavla.pip')}: {pips[0]}
        </span>
        <span className="tchip tchip--light" aria-hidden="true" />
      </div>

      <footer className="tcontrols">
        <div className="tdice" key={rollKey}>
          {diceView.map((d, i) => (
            <Die key={i} value={d.v} used={d.used} dark={state.turn === BOT_P} />
          ))}
        </div>
        <div className="tcontrols__btns">
          {state.turn === ME && state.phase === 'rolling' && (
            <button className="btn tbtn-roll" onClick={doRoll}>
              {t('tavla.roll')}
            </button>
          )}
          {myTurn && (
            <button className="btn btn--ghost" onClick={doUndo} disabled={undo.current.length === 0}>
              {t('tavla.undo')}
            </button>
          )}
          <span className="tstatus">
            {myTurn ? (selected === null ? t('tavla.pickChecker') : t('tavla.pickTarget')) : state.turn === BOT_P && state.phase !== 'gameOver' && state.phase !== 'matchOver' ? t('tavla.botThinking') : ''}
          </span>
        </div>
      </footer>


      {showEnd && (
        <Modal title={state.phase === 'matchOver' ? t('tavla.matchOver') : t('tavla.gameOver', { n: state.gameNo })}>
          <p className={`result ${result!.winner === ME ? 'result--win' : 'result--lose'}`}>
            {result!.winner === ME ? t('tavla.youWonGame') : t('tavla.botWonGame')}
            {result!.mars && <span className="mars"> · {t('tavla.mars')}</span>}
          </p>
          <p className="tend-score">
            +{result!.points} · {t('tavla.you')} {state.score[0]} – {state.score[1]} {t('tavla.bot')}
          </p>
          {state.phase === 'matchOver' && (
            <p className={`result ${state.matchWinner === ME ? 'result--win' : 'result--lose'}`}>{state.matchWinner === ME ? t('tavla.youWonMatch') : t('tavla.botWonMatch')}</p>
          )}
          <div className="modal__actions">
            {state.phase === 'matchOver' ? (
              <>
                <button className="btn btn--ghost" onClick={onExit}>
                  {t('common.backToMenu')}
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    assignRef.current = null;
                    update(newMatch(config, cryptoRng));
                  }}
                >
                  {t('pisti.playAgain')}
                </button>
              </>
            ) : (
              <button
                className="btn"
                onClick={() => {
                  assignRef.current = null;
                  update(nextGame(state, cryptoRng));
                }}
              >
                {t('tavla.nextGame')}
              </button>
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
