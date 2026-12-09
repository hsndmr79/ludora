// Satranc ekrani: bilgisayara karsi (3 seviye) ya da ayni cihazda iki kisi. Tikla-tasi ve surukle-birak,
// gecerli kareler, son hamle, sah uyarisi, terfi secimi, hamle listesi (SAN), alinan taslar, geri alma, PGN.
// Oyun her hamlede kaydedilir; ekrandan cikip donunce kaldigi yerden devam eder.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { B, Game, K, N, P, Q, R, sqName, uciOf, type Result, type Side } from './engine';
import type { Level } from './ai';
import { Modal } from '../../ui/Modal';
import { playChess } from '../../ui/sfx';
import { useSettings } from '../../net/settings';
import { Emo } from '../../ui/Emoji';
import { GIcon } from '../../ui/GIcon';
import { useTurnClock } from '../../ui/Celebrate';
import { gamePointFromClient, localGamePoint } from '../../ui/gameCoordinates';
import type { SatrancAction, SatrancState } from '../../server/satrancAdapter';
import './satranc.css';

type Mode = 'bot' | 'local' | 'online';

/** Cevrimici masa: durum sunucudan gelir, hamleler sunucuya gider. */
export interface SatrancOnlineProps {
  pub: SatrancState;
  /** Benim koltugum */
  me: 0 | 1;
  /** Koltuk adlari */
  names: [string, string];
  bots: [boolean, boolean];
  deadline: number | null;
  send: (a: SatrancAction) => Promise<boolean>;
}

function fromMoves(moves: string[], resignedSide?: Side): Game {
  const g = new Game();
  for (const m of moves) if (!g.play(m)) break;
  if (resignedSide) g.resign(resignedSide);
  return g;
}
const onlineSide = (pub: SatrancState, seat: number): Side => (seat === pub.white ? 1 : -1);
function onlineGame(pub: SatrancState): Game {
  const loser = pub.result?.reason === 'resign' && pub.result.winner !== null ? (-onlineSide(pub, pub.result.winner) as Side) : undefined;
  return fromMoves(pub.moves, loser);
}
interface Setup {
  mode: Mode;
  level: Level;
  /** bota karsi oyuncunun rengi */
  me: Side;
}
interface Saved extends Setup {
  moves: string[];
  resigned?: Side;
}
const STORE = 'ludora.satranc.v1';

/** Tas gorselleri: Gemini resimleri gelince true yapilir (public/chess/wK.webp ...). */
const PIECE_IMG = true;
const GLYPH: Record<number, string> = { [K]: '♚', [Q]: '♛', [R]: '♜', [B]: '♝', [N]: '♞', [P]: '♟' };
const LET: Record<number, string> = { [K]: 'K', [Q]: 'Q', [R]: 'R', [B]: 'B', [N]: 'N', [P]: 'P' };
const VAL: Record<number, number> = { [P]: 1, [N]: 3, [B]: 3, [R]: 5, [Q]: 9, [K]: 0 };
const FIG: Record<string, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };

function Piece({ v, className = '', style }: { v: number; className?: string; style?: CSSProperties }) {
  const t = Math.abs(v);
  const c = v > 0 ? 'w' : 'b';
  if (PIECE_IMG) return <img className={`ch-pc ${className}`} style={style} src={`/chess/${c}${LET[t]}.webp`} alt="" draggable={false} />;
  return <span className={`ch-pc ch-pc--${c} ${className}`} style={style}>{GLYPH[t]}{'︎'}</span>;
}

function loadSaved(): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? '') as Saved;
    if (s && Array.isArray(s.moves) && (s.mode === 'bot' || s.mode === 'local')) return s;
  } catch {
    /* kayit yok */
  }
  return null;
}

function restore(s: Saved): Game {
  const g = new Game();
  for (const m of s.moves) if (!g.play(m)) break;
  if (s.resigned) g.resign(s.resigned);
  return g;
}

export default function SatrancGame({ onExit, online }: { onExit: () => void; online?: SatrancOnlineProps }) {
  const { t } = useTranslation();
  const { settings, set } = useSettings();
  const initial = useMemo(() => (online ? null : loadSaved()), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [setup, setSetup] = useState<Setup | null>(online ? { mode: 'online', level: 'normal', me: onlineSide(online.pub, online.me) } : initial ? { mode: initial.mode, level: initial.level, me: initial.me } : null);
  const [showSetup, setShowSetup] = useState(!online && !initial);
  const gameRef = useRef<Game>(online ? onlineGame(online.pub) : initial ? restore(initial) : new Game());
  const [ver, setVer] = useState(0);
  const g = gameRef.current;
  const bump = () => setVer((v) => v + 1);

  const [sel, setSel] = useState<number | null>(null);
  const [promo, setPromo] = useState<{ from: number; to: number } | null>(null);
  const [drag, setDrag] = useState<{ from: number; x: number; y: number; on: boolean } | null>(null);
  const [anim, setAnim] = useState<{ to: number; dx: number; dy: number; k: number } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [flipLocal, setFlipLocal] = useState(false);
  const [modal, setModal] = useState<'result' | 'help' | 'resign' | 'leave' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const status: Result = useMemo(() => g.status(), [g, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const legal = useMemo(() => (status.over ? [] : g.pos.moves()), [g, ver, status.over]); // eslint-disable-line react-hooks/exhaustive-deps
  const turn = g.pos.turn;
  const mode = setup?.mode ?? 'bot';
  const me: Side = setup?.me ?? 1;
  const botSide: Side | 0 = mode === 'bot' ? (-me as Side) : 0;
  const humanTurn = !status.over && turn !== botSide && !showSetup && (mode !== 'online' || turn === me);
  const flipped = mode === 'local' ? flipLocal : me === -1;
  useTurnClock(online?.deadline ?? null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!online?.deadline) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [online?.deadline]);
  const secsLeft = online?.deadline ? Math.max(0, Math.ceil((online.deadline - now) / 1000)) : null;
  const last = g.played[g.played.length - 1];

  // ---- kayit
  useEffect(() => {
    if (!setup || setup.mode === 'online') return;
    const s: Saved = { ...setup, moves: g.played.map((p) => p.uci), ...(g.resigned ? { resigned: g.resigned } : {}) };
    localStorage.setItem(STORE, JSON.stringify(s));
  }, [ver, setup, g]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    listRef.current?.scrollTo({ left: listRef.current.scrollWidth, behavior: 'smooth' });
  }, [ver]);

  // ---- hamle uygula (ses + kayma animasyonu)
  const sqCenter = useCallback(
    (s: number) => {
      const f = s & 7, r = s >> 3;
      const col = flipped ? 7 - f : f;
      const row = flipped ? r : 7 - r;
      return { col, row };
    },
    [flipped],
  );
  const apply = useCallback(
    (uci: string, animate: boolean) => {
      const p = g.play(uci);
      if (!p) return false;
      setSel(null);
      if (animate) {
        const a = sqCenter(p.move.from), b = sqCenter(p.move.to);
        setAnim({ to: p.move.to, dx: a.col - b.col, dy: a.row - b.row, k: g.played.length });
      } else setAnim(null);
      const st = g.status();
      if (st.over) {
        playChess(st.reason === 'checkmate' ? 'check' : 'move');
        window.setTimeout(() => playChess('end'), 250);
        if (!online) window.setTimeout(() => setModal('result'), 700);
      } else if (st.check) playChess('check');
      else if (p.move.flags & 4) playChess('castle');
      else playChess(p.move.captured ? 'capture' : 'move');
      bump();
      return true;
    },
    [g, sqCenter],
  );

  // ---- cevrimici: sunucudan gelen hamleleri uygula (rakibin hamlesi kayarak gelir)
  useEffect(() => {
    if (!online) return;
    const pub = online.pub;
    const mine = g.played.map((p) => p.uci);
    // Gonderdigim hamle sunucuya henuz yansimadiysa (sunucu benim gerimde) bekle
    if (!pub.result && pub.moves.length < mine.length && pub.moves.every((u, i) => mine[i] === u)) return;
    const prefix = mine.every((u, i) => pub.moves[i] === u);
    if (prefix && pub.moves.length >= mine.length) {
      for (let i = mine.length; i < pub.moves.length; i++) apply(pub.moves[i]!, i === pub.moves.length - 1);
      if (pub.result?.reason === 'resign' && !g.resigned) {
        gameRef.current.resign(-onlineSide(pub, pub.result.winner ?? 0) as Side);
        playChess('end');
        bump();
      }
    } else {
      gameRef.current = onlineGame(pub);
      setSel(null);
      setAnim(null);
      bump();
    }
  }, [online?.pub]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- yapay zeka (ayri is parcacigi)
  const workerRef = useRef<Worker | null>(null);
  const reqId = useRef(0);
  useEffect(() => {
    const w = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = w;
    return () => w.terminate();
  }, []);
  useEffect(() => {
    const w = workerRef.current;
    if (!w || showSetup || status.over || mode !== 'bot' || turn !== botSide) return;
    const id = ++reqId.current;
    const started = performance.now();
    setThinking(true);
    w.onmessage = (e: MessageEvent<{ id: number; uci: string | null }>) => {
      if (e.data.id !== reqId.current || !e.data.uci) return;
      const wait = Math.max(0, 450 - (performance.now() - started));
      window.setTimeout(() => {
        if (id !== reqId.current) return;
        setThinking(false);
        apply(e.data.uci!, true);
      }, wait);
    };
    w.postMessage({ id, fen: g.pos.fen(), level: setup?.level ?? 'normal' });
    return () => {
      reqId.current++;
      setThinking(false);
    };
  }, [ver, showSetup, status.over, mode, turn, botSide, g, setup?.level, apply]);

  // ---- oyuncu hamlesi (cevrimicide once ekranda oynanir, sonra sunucuya gider; reddedilirse geri sarilir)
  const play = (uci: string, animate: boolean) => {
    if (!apply(uci, animate)) return false;
    if (online)
      void online.send({ type: 'move', uci }).then((ok) => {
        if (!ok) {
          gameRef.current = onlineGame(online.pub);
          bump();
        }
      });
    return true;
  };
  const targetsOf = (from: number) => legal.filter((m) => m.from === from);
  const tryMove = (from: number, to: number, animate: boolean) => {
    const ms = legal.filter((m) => m.from === from && m.to === to);
    if (!ms.length) return false;
    if (ms.some((m) => m.promo)) {
      setPromo({ from, to });
      setSel(null);
      return true;
    }
    return play(uciOf(ms[0]!), animate);
  };
  const ownPiece = (s: number) => {
    const v = g.pos.board[s]!;
    return v !== 0 && Math.sign(v) === turn;
  };

  const squareAt = (x: number, y: number): number | null => {
    const el = boardRef.current;
    if (!el) return null;
    const point = localGamePoint(el, x, y);
    const col = Math.floor((point.x / el.clientWidth) * 8);
    const row = Math.floor((point.y / el.clientHeight) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const f = flipped ? 7 - col : col;
    const r = flipped ? row : 7 - row;
    return r * 8 + f;
  };

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!humanTurn || promo) return;
    const s = squareAt(e.clientX, e.clientY);
    if (s === null) return;
    if (sel !== null && sel !== s && targetsOf(sel).some((m) => m.to === s)) {
      tryMove(sel, s, true);
      return;
    }
    if (ownPiece(s)) {
      setSel(s);
      const point = gamePointFromClient(e.clientX, e.clientY);
      setDrag({ from: s, ...point, on: false });
      e.currentTarget.setPointerCapture(e.pointerId);
    } else setSel(null);
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const point = gamePointFromClient(e.clientX, e.clientY);
    const moved = drag.on || Math.hypot(point.x - drag.x, point.y - drag.y) > 6;
    setDrag({ ...drag, ...point, on: moved });
  };
  const onUp = (e: RPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (!d.on) return; // tiklama: secim kalir
    const s = squareAt(e.clientX, e.clientY);
    if (s !== null && s !== d.from && tryMove(d.from, s, false)) return;
  };

  const choosePromo = (pt: number) => {
    if (!promo) return;
    const m = legal.find((x) => x.from === promo.from && x.to === promo.to && x.promo === pt);
    setPromo(null);
    if (m) play(uciOf(m), true);
  };

  // ---- kontroller
  const undo = () => {
    if (!g.played.length || promo) return;
    reqId.current++;
    setThinking(false);
    g.undo();
    // bota karsi: botun hamlesini de geri al (sira oyuncuya donsun)
    if (mode === 'bot' && g.pos.turn === botSide && g.played.length) g.undo();
    setSel(null);
    setAnim(null);
    setModal(null);
    bump();
  };
  const startNew = (s: Setup) => {
    reqId.current++;
    gameRef.current = new Game();
    setSetup(s);
    setShowSetup(false);
    setSel(null);
    setPromo(null);
    setAnim(null);
    setModal(null);
    setThinking(false);
    setFlipLocal(false);
    bump();
  };
  const resign = () => {
    if (online) {
      setModal(null);
      void online.send({ type: 'resign' });
      return;
    }
    const side: Side = mode === 'bot' ? me : turn;
    g.resign(side);
    setModal(null);
    playChess('end');
    bump();
    window.setTimeout(() => setModal('result'), 300);
  };
  const copyPgn = async () => {
    const names = mode === 'online' ? [sideName(1), sideName(-1)] : mode === 'bot' ? (me === 1 ? [t('satranc.you'), t('satranc.bot')] : [t('satranc.bot'), t('satranc.you')]) : [t('satranc.white'), t('satranc.black')];
    const d = new Date();
    const text = g.pgn({ Date: `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`, White: names[0]!, Black: names[1]! });
    try {
      await navigator.clipboard.writeText(text);
      setToast(t('satranc.copied'));
    } catch {
      setToast(text.slice(0, 120));
    }
  };

  // ---- gorunum
  const selTargets = sel !== null ? targetsOf(sel) : [];
  const targetSet = new Map(selTargets.map((m) => [m.to, m]));
  const checkSq = (status.over ? status.reason === 'checkmate' : status.check) ? g.pos.kings[turn === 1 ? 0 : 1] : -1;
  const [capW, capB] = g.captured();
  const material = (xs: number[]) => xs.reduce((a, x) => a + VAL[x]!, 0);
  const diff = material(capW) - material(capB); // beyaz lehine

  const oppSeat = online ? 1 - online.me : 0;
  const sideName = (s: Side) => (mode === 'online' ? (s === me ? t('satranc.you') : (online?.names[oppSeat] ?? '?')) : mode === 'bot' ? (s === me ? t('satranc.you') : `${t('satranc.bot')} · ${t(`satranc.levels.${setup?.level ?? 'normal'}`)}`) : s === 1 ? t('satranc.white') : t('satranc.black'));
  const bottomSide: Side = flipped ? -1 : 1;
  const Bar = ({ side }: { side: Side }) => {
    const caps = side === 1 ? capW : capB;
    const adv = side === 1 ? diff : -diff;
    const active = !status.over && turn === side;
    return (
      <div className={`ch-player ${active ? 'is-turn' : ''}`}>
        <span className={`ch-player__dot ch-player__dot--${side === 1 ? 'w' : 'b'}`} />
        <strong>
          {mode === 'bot' && side === botSide && <GIcon name="robot" />} {sideName(side)}
          {mode === 'online' && side !== me && online?.bots[oppSeat] && <em className="botbadge">{t('common.bot')}</em>}
        </strong>
        {active && secsLeft !== null && <span className={`ch-clock ${secsLeft <= 10 ? 'is-hurry' : ''}`}>{secsLeft}</span>}
        {active && thinking && side === botSide && <span className="ch-dots" aria-label={t('satranc.thinking')}><i /><i /><i /></span>}
        <span className="ch-caps">
          {[...caps].sort((a, b) => VAL[b]! - VAL[a]!).map((pt, i) => (
            <Piece key={i} v={side === 1 ? -pt : pt} className="ch-pc--cap" />
          ))}
          {adv > 0 && <small>+{adv}</small>}
        </span>
      </div>
    );
  };

  const statusText = status.over
    ? resultTitle(status, mode, me, t)
    : thinking
      ? t('satranc.thinking')
      : status.check
        ? t('satranc.check')
        : mode === 'online'
          ? turn === me
            ? t('satranc.yourTurn')
            : t('satranc.oppTurn', { name: sideName(turn) })
          : mode === 'bot'
          ? turn === me
            ? t('satranc.yourTurn')
            : t('satranc.botTurn')
          : t('satranc.turnOf', { side: turn === 1 ? t('satranc.white') : t('satranc.black') });

  const squares = [];
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const f = flipped ? 7 - col : col;
      const r = flipped ? row : 7 - row;
      const s = r * 8 + f;
      const v = g.pos.board[s]!;
      const light = (r + f) % 2 === 1;
      const tgt = targetSet.get(s);
      const isLast = last && (last.move.from === s || last.move.to === s);
      const hideForDrag = drag?.on && drag.from === s;
      const moving = anim && anim.to === s;
      squares.push(
        <div key={s} className={`ch-sq ${light ? 'is-light' : 'is-dark'} ${isLast ? 'is-last' : ''} ${sel === s ? 'is-sel' : ''} ${checkSq === s ? 'is-check' : ''}`} data-sq={sqName(s)}>
          {col === 0 && <span className="ch-coord ch-coord--r">{r + 1}</span>}
          {row === 7 && <span className="ch-coord ch-coord--f">{'abcdefgh'[f]}</span>}
          {v !== 0 && !hideForDrag && (
            <Piece
              key={moving ? `m${anim.k}` : 'p'}
              v={v}
              className={moving ? 'is-moving' : ''}
              style={moving ? ({ '--dx': `${anim.dx * 100}%`, '--dy': `${anim.dy * 100}%` } as CSSProperties) : undefined}
            />
          )}
          {tgt && <span className={tgt.captured ? 'ch-cap' : 'ch-dot'} />}
        </div>,
      );
    }

  const pairs: { n: number; w?: string; b?: string; wi: number; bi: number }[] = [];
  g.played.forEach((p, i) => {
    const n = Math.floor(i / 2);
    if (i % 2 === 0) pairs.push({ n: n + 1, w: p.san, wi: i, bi: i + 1 });
    else pairs[n]!.b = p.san;
  });
  const fig = (san?: string) => san?.replace(/^[KQRBN]/, (c) => FIG[c]!).replace(/=([QRBN])/, (_, c: string) => `=${FIG[c]}`);

  return (
    <div className={`ch ${flipped ? 'is-flipped' : ''}`}>
      <header className="ch-bar">
        <button className="iconbtn" onClick={online && !status.over ? () => setModal('leave') : onExit} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <strong className="ch-bar__title">{t('games.satranc.name')}</strong>
        <button className="iconbtn" onClick={copyPgn} aria-label={t('satranc.copyPgn')} title={t('satranc.copyPgn')}>
          <small className="ch-pgnbtn">PGN</small>
        </button>
        <button className="iconbtn" onClick={() => set({ sound: !settings.sound })} aria-label={t('rulet.sound')} aria-pressed={settings.sound}>
          <Emo e={settings.sound ? '🔔' : '🔕'} />
        </button>
        <button className="iconbtn" onClick={() => setModal('help')} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <main className="ch-main">
        <Bar side={-bottomSide as Side} />
        <div className="ch-boardwrap">
          <div ref={boardRef} className={`ch-board ${humanTurn ? 'is-live' : ''}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)} role="grid" aria-label={t('games.satranc.name')}>
            {squares}
          </div>
          {promo && (
            <div className="ch-promo" role="dialog" aria-label={t('satranc.promote')}>
              <p>{t('satranc.promote')}</p>
              <div>
                {[Q, R, B, N].map((pt) => (
                  <button key={pt} onClick={() => choosePromo(pt)} aria-label={t(`satranc.piece.${LET[pt]}`)}>
                    <Piece v={pt * turn} />
                  </button>
                ))}
              </div>
              <button className="btn btn--ghost" onClick={() => setPromo(null)}>
                {t('common.cancel')}
              </button>
            </div>
          )}
        </div>
        <Bar side={bottomSide} />
        <p className={`ch-status ${status.over ? 'is-over' : status.check ? 'is-check' : ''}`} role="status">
          {statusText}
        </p>
        <div className="ch-moves" ref={listRef} aria-label={t('satranc.moves')}>
          {pairs.length === 0 && <small>{t('satranc.noMoves')}</small>}
          {pairs.map((p) => (
            <span key={p.n} className="ch-mv">
              <i>{p.n}.</i>
              <b className={p.wi === g.played.length - 1 ? 'is-last' : ''}>{fig(p.w)}</b>
              {p.b && <b className={p.bi === g.played.length - 1 ? 'is-last' : ''}>{fig(p.b)}</b>}
            </span>
          ))}
        </div>
      </main>

      <footer className="ch-foot">
        {mode !== 'online' && <button className="btn btn--ghost" onClick={undo} disabled={!g.played.length || (mode === 'bot' && g.played.length === 1 && botSide === 1)}>
          ↶ {t('satranc.undo')}
        </button>}
        {mode === 'local' && (
          <button className="btn btn--ghost" onClick={() => setFlipLocal((f) => !f)}>
            ⇅ {t('satranc.flip')}
          </button>
        )}
        <button className="btn btn--ghost" onClick={() => setModal('resign')} disabled={status.over || (!online && !g.played.length)}>
          <Emo e="🏳️" /> {t('satranc.resign')}
        </button>
        {mode !== 'online' && <button className="btn btn--gold" onClick={() => setShowSetup(true)}>
          {t('satranc.newGame')}
        </button>}
      </footer>

      {drag?.on && g.pos.board[drag.from] !== 0 && (
        <div className="ch-ghost" style={{ left: drag.x, top: drag.y, width: (boardRef.current?.clientWidth ?? 320) / 8, height: (boardRef.current?.clientWidth ?? 320) / 8 }}>
          <Piece v={g.pos.board[drag.from]!} />
        </div>
      )}
      {toast && <div className="ch-toast">{toast}</div>}

      {showSetup && <SetupModal initial={setup} onStart={startNew} onClose={setup ? () => setShowSetup(false) : onExit} />}
      {modal === 'help' && <Help onClose={() => setModal(null)} />}
      {modal === 'resign' && (
        <Modal title={t('satranc.resign')} onClose={() => setModal(null)}>
          <p>{t('satranc.resignConfirm')}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setModal(null)}>
              {t('common.cancel')}
            </button>
            <button className="btn btn--gold" onClick={resign}>
              {t('satranc.resign')}
            </button>
          </div>
        </Modal>
      )}
      {modal === 'leave' && (
        <Modal title={t('satranc.resign')} onClose={() => setModal(null)}>
          <p>{t('online.leaveText')}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setModal(null)}>
              {t('common.cancel')}
            </button>
            <button className="btn btn--gold" onClick={onExit}>
              {t('common.back')}
            </button>
          </div>
        </Modal>
      )}
      {modal === 'result' && status.over && (
        <Modal title={resultTitle(status, mode, me, t)} onClose={() => setModal(null)}>
          <p className="ch-result__why">{t(`satranc.reason.${status.reason}`)}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={copyPgn}>
              {t('satranc.copyPgn')}
            </button>
            <button className="btn btn--ghost" onClick={() => setModal(null)}>
              {t('satranc.viewBoard')}
            </button>
            <button className="btn btn--gold" onClick={() => setShowSetup(true)}>
              {t('satranc.newGame')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function resultTitle(st: Extract<Result, { over: true }>, mode: Mode, me: Side, t: TFunction) {
  if (st.winner === 0) return t('satranc.draw');
  if (mode !== 'local') return st.winner === me ? t('satranc.youWon') : t('satranc.youLost');
  return st.winner === 1 ? t('satranc.whiteWon') : t('satranc.blackWon');
}

function SetupModal({ initial, onStart, onClose }: { initial: Setup | null; onStart: (s: Setup) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>(initial?.mode ?? 'bot');
  const [level, setLevel] = useState<Level>(initial?.level ?? 'normal');
  const [color, setColor] = useState<'w' | 'b' | 'r'>(initial ? (initial.me === 1 ? 'w' : 'b') : 'w');
  const start = () => onStart({ mode, level, me: color === 'w' ? 1 : color === 'b' ? -1 : Math.random() < 0.5 ? 1 : -1 });
  return (
    <Modal title={t('satranc.setupTitle')} onClose={onClose}>
      <div className="ch-setup">
        <span className="field__label">{t('satranc.mode')}</span>
        <div className="seg">
          <button className={mode === 'bot' ? 'is-on' : ''} onClick={() => setMode('bot')}>
            <GIcon name="robot" /> {t('satranc.vsBot')}
          </button>
          <button className={mode === 'local' ? 'is-on' : ''} onClick={() => setMode('local')}>
            <Emo e="👥" /> {t('satranc.local')}
          </button>
        </div>
        {mode === 'bot' && (
          <>
            <span className="field__label">{t('satranc.level')}</span>
            <div className="seg">
              {(['easy', 'normal', 'hard'] as const).map((l) => (
                <button key={l} className={level === l ? 'is-on' : ''} onClick={() => setLevel(l)}>
                  {t(`satranc.levels.${l}`)}
                </button>
              ))}
            </div>
            <span className="field__label">{t('satranc.color')}</span>
            <div className="seg">
              <button className={color === 'w' ? 'is-on' : ''} onClick={() => setColor('w')}>
                <span className="ch-swatch ch-swatch--w" /> {t('satranc.white')}
              </button>
              <button className={color === 'b' ? 'is-on' : ''} onClick={() => setColor('b')}>
                <span className="ch-swatch ch-swatch--b" /> {t('satranc.black')}
              </button>
              <button className={color === 'r' ? 'is-on' : ''} onClick={() => setColor('r')}>
                🎲 {t('satranc.random')}
              </button>
            </div>
          </>
        )}
        {mode === 'local' && <p className="field__hint">{t('satranc.localHint')}</p>}
      </div>
      <div className="modal__actions">
        <button className="btn btn--gold" onClick={start}>
          {t('satranc.start')}
        </button>
      </div>
    </Modal>
  );
}

function Help({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const rules = t('satranc.rules', { returnObjects: true }) as string[];
  return (
    <Modal title={t('satranc.rulesTitle')} onClose={onClose}>
      <ol className="ch-rules">
        {rules.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ol>
      <div className="modal__actions">
        <button className="btn btn--gold" onClick={onClose}>
          {t('common.close')}
        </button>
      </div>
    </Modal>
  );
}

