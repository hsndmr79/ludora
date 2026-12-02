import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng } from '../cards';
import { Modal } from '../../ui/Modal';
import { TileView } from '../okey/TileView';
import { layout, syncRack, type Rack } from '../okey/rack';
import { isJoker, pairsInfo, type Tile } from '../okey/tiles';
import { canAttach, isPair, validateMeld } from './melds';
import { bestPointMelds } from './solver';
import {
  attach,
  canSwapOkey,
  canTakeDiscard,
  checkOpen,
  discard,
  discardPenalty,
  drawPile,
  layMeld,
  newGame,
  nextHand,
  open,
  partnerOf,
  prevSeat,
  returnDiscard,
  swapOkey,
  takeDiscard,
  type Okey101Config,
  type Okey101State,
} from './engine';
import { planDraw, planPlay, type BotAction } from './bot';
import '../okey/okey.css';
import './okey101.css';

const ME = 0;
const COLS = 15;
const SLOTS = COLS * 2;
const BOT_NAMES = ['Mira', 'Kaan', 'Leo'];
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

interface Props {
  config: Okey101Config;
  onExit: () => void;
}

export default function Okey101Game({ config, onExit }: Props) {
  const { t } = useTranslation();
  const [state, setState] = useState<Okey101State>(() => newGame(config, cryptoRng));
  const [rack, setRack] = useState<Rack>(() => Array(SLOTS).fill(null));
  const [selected, setSelected] = useState<string[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const toastKey = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const botQueue = useRef<BotAction[]>([]);

  const names = useMemo(() => [t('okey.you'), ...BOT_NAMES], [t]);
  const myHand = state.hands[ME];
  const tileById = useMemo(() => new Map(myHand.map((x) => [x.id, x])), [myHand]);

  const say = useCallback((text: string) => setToast({ key: ++toastKey.current, text }), []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast((x) => (x?.key === toast.key ? null : x)), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    setRack(arrange101(stateRef.current.hands[ME], stateRef.current));
    setSelected([]);
  }, [state.handNo]);
  useEffect(() => {
    setRack((r) => syncRack(r, myHand));
    setSelected((sel) => sel.filter((id) => myHand.some((x) => x.id === id)));
  }, [myHand]);

  const update = useCallback(
    (next: Okey101State) => {
      stateRef.current = next;
      setState(next);
      const ev = next.lastEvent;
      if (!ev) return;
      if (ev.type === 'open') {
        const pts = next.table.filter((m) => m.owner === ev.seat).reduce((n, m) => n + (validateMeld(m.tiles, next.okey)?.points ?? 0), 0);
        say(next.opened[ev.seat] === 'pairs' ? t('o101.openedPairs', { name: names[ev.seat] }) : t('o101.opened', { name: names[ev.seat], n: pts }));
      } else if (ev.penalty) {
        say(ev.type === 'swap' ? t('o101.swapPenalty', { name: names[ev.seat] }) : t('o101.penaltyMsg', { name: names[ev.seat] }));
      }
    },
    [names, say, t],
  );

  const applyBot = useCallback((s: Okey101State, seat: number, a: BotAction): Okey101State => {
    switch (a.type) {
      case 'draw':
        return drawPile(s, seat);
      case 'take':
        return takeDiscard(s, seat);
      case 'return':
        return returnDiscard(s, seat);
      case 'open':
        return open(s, seat, a.groups, a.kind);
      case 'lay':
        return layMeld(s, seat, a.ids);
      case 'attach':
        return attach(s, seat, a.tileId, a.meldId);
      case 'swap':
        return swapOkey(s, seat, a.tileId, a.meldId);
      case 'discard':
        return discard(s, seat, a.tileId);
    }
  }, []);

  // Botlar
  useEffect(() => {
    const s = state;
    if (s.turn === ME || s.phase === 'handOver' || s.phase === 'gameOver') {
      botQueue.current = [];
      return;
    }
    const seat = s.turn;
    const id = window.setTimeout(
      () => {
        const cur = stateRef.current;
        if (cur.turn !== seat) return;
        try {
          if (cur.phase === 'draw') {
            botQueue.current = [];
            update(applyBot(cur, seat, planDraw(cur, seat)));
            return;
          }
          if (!botQueue.current.length) botQueue.current = planPlay(cur, seat, cryptoRng);
          const a = botQueue.current.shift();
          if (!a) return;
          if (a.type === 'return') botQueue.current = [];
          update(applyBot(cur, seat, a));
        } catch {
          // Beklenmeyen durumda guvenli hamle: en buyuk tasi at
          botQueue.current = [];
          if (cur.phase === 'play') {
            const tile = cur.hands[seat].filter((x) => !isJoker(x, cur.okey)).sort((a, b) => b.num - a.num)[0] ?? cur.hands[seat][0];
            if (cur.mustUse && !cur.laidThisTurn) update(returnDiscard(cur, seat));
            else update(discard({ ...cur, mustUse: null }, seat, tile.id));
          }
        }
      },
      s.phase === 'draw' ? 550 : botQueue.current.length ? 520 : 750,
    );
    return () => window.clearTimeout(id);
  }, [state, update, applyBot]);

  const myTurn = state.turn === ME && (state.phase === 'draw' || state.phase === 'play');
  const canDraw = myTurn && state.phase === 'draw';
  const inPlay = myTurn && state.phase === 'play';
  const opened = state.opened[ME];

  // Istakadaki perler (acma onizlemesi)
  const segs = useMemo(() => segments(rack), [rack]);
  const meldSegs = useMemo(() => segs.filter((g) => g.length >= 3 && validateMeld(g.map((id) => tileById.get(id)!).filter(Boolean), state.okey)), [segs, tileById, state.okey]);
  const pairSegs = useMemo(() => segs.filter((g) => g.length === 2 && isPair(tileById.get(g[0])!, tileById.get(g[1])!, state.okey)), [segs, tileById, state.okey]);
  const rackPoints = useMemo(() => meldSegs.reduce((n, g) => n + (validateMeld(g.map((id) => tileById.get(id)!), state.okey)?.points ?? 0), 0), [meldSegs, tileById, state.okey]);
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
    return rack.filter((id) => id && selected.includes(id)).map((id) => tileById.get(id!)!);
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

  const err = (key: string) => say(t(`o101.err.${key}`));

  const doOpen = (kind: 'melds' | 'pairs') => {
    const groups = kind === 'melds' ? meldSegs : pairSegs;
    const c = checkOpen(state, ME, groups, kind);
    if (!c.ok) return err(c.error ?? 'invalidMeld');
    setSelected([]);
    update(open(state, ME, groups, kind));
  };
  const doLay = () => {
    try {
      update(layMeld(state, ME, orderedSelection().map((x) => x.id)));
      setSelected([]);
    } catch {
      err('invalidMeld');
    }
  };
  const tapMeld = (meldId: number) => {
    if (!one || !attachTargets.has(meldId)) return;
    if (canSwapOkey(state, ME, one.id, meldId)) update(swapOkey(state, ME, one.id, meldId));
    else update(attach(state, ME, one.id, meldId));
    setSelected([]);
  };
  const doDiscard = (id: string) => {
    if (!inPlay) return;
    if (state.mustUse) return err('mustUse');
    setSelected([]);
    update(discard(state, ME, id));
  };

  // Surukle-birak (istaka ici + atma)
  const onTileDown = (e: RPointerEvent, id: string, fromSlot: number) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag({ id, fromSlot, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false });
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8;
    setDrag({ ...drag, x: e.clientX, y: e.clientY, moved });
  };
  const onUp = (e: RPointerEvent) => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) {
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
        if (canSwapOkey(state, ME, tile.id, mId)) update(swapOkey(state, ME, tile.id, mId));
        else if (myHand.length > 1 && state.table.find((m) => m.id === mId && m.kind !== 'pair' && canAttach(m.tiles, tile, state.okey))) update(attach(state, ME, tile.id, mId));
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
    if (state.turn !== ME) return t('okey.waiting', { name: names[state.turn] });
    if (state.phase === 'draw') return t('o101.drawHint');
    if (state.mustUse) return t('o101.mustUseHint');
    if (!opened) return t('o101.openHint', { n: rackPoints });
    return t('o101.playHint');
  })();

  const result = state.result;
  const dragTile = drag?.moved ? tileById.get(drag.id) : null;
  const teamOf = (seat: number) => (config.teams ? (seat % 2 === ME % 2 ? 'mate' : 'rival') : undefined);

  return (
    <div className={`okey o101 ${drag?.moved ? 'is-dragging' : ''}`} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}>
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
          {[1, 2, 3].map((seat) => (
            <div key={seat} className={`oseat oseat--${POS[seat]} ${state.turn === seat ? 'is-turn' : ''}`}>
              <div className={`plate ${state.turn === seat ? 'plate--active' : ''} ${teamOf(seat) ? `plate--${teamOf(seat)}` : ''}`}>
                <span className={`avatar ${state.turn === seat ? 'avatar--turn' : ''}`}>{names[seat].slice(0, 1)}</span>
                <span className="plate__meta">
                  <span className="plate__name">
                    {names[seat]} <em className="botbadge">{t('common.bot')}</em>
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
                  className={`odiscard odiscard--${CORNER[seat]} ${active ? 'is-active' : ''}`}
                  data-drop={mine ? 'discard' : undefined}
                  onClick={() => {
                    if (takeable && canTakeDiscard(state, ME)) update(takeDiscard(state, ME));
                    else if (mine && one) doDiscard(one.id);
                  }}
                >
                  {top ? <TileView key={top.id} tile={top} okey={state.okey} className={`odrop-${POS[seat]}`} /> : <span className="odiscard__empty">{mine ? t('okey.discardHere') : ''}</span>}
                  {pile.length > 1 && <span className="odiscard__count">{pile.length}</span>}
                </div>
              );
            })}

            <div className="o101-top">
              <button className={`opile ${canDraw ? 'is-active' : ''}`} onClick={() => canDraw && update(drawPile(state, ME))} disabled={!canDraw}>
                {state.pile.length > 0 && <TileView faceDown okey={state.okey} />}
                <span className="opile__count">{state.pile.length}</span>
              </button>
              <div className="oindicator">
                <TileView tile={state.indicator} okey={{ color: state.indicator.color, num: -1 }} />
                <span className="oindicator__label">{t('okey.indicator')}</span>
              </div>
            </div>

            <div className="o101-melds">
              {state.table.length === 0 && <span className="o101-melds__empty">{t('o101.noMelds')}</span>}
              {state.table.map((m) => (
                <div
                  key={m.id}
                  className={`o101-meld o101-meld--s${m.owner} ${attachTargets.has(m.id) ? 'is-target' : ''}`}
                  data-drop={`meld:${m.id}`}
                  onClick={() => tapMeld(m.id)}
                >
                  {m.tiles.map((tile) => (
                    <TileView key={tile.id} tile={tile} okey={state.okey} />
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
            <span className={`avatar ${state.turn === ME ? 'avatar--turn' : ''}`}>{names[ME].slice(0, 1)}</span>
            <span className="plate__meta">
              <span className="plate__name">{names[ME]}</span>
              <span className="plate__stat">
                {t('o101.score', { n: state.scores[ME] })}
                {opened && <b className="o101-open"> ✓</b>}
              </span>
            </span>
          </div>
          <span className={`ome__status ${state.turn === ME ? 'is-on' : ''}`}>{status}</span>
        </div>
        <div className="orack o101-rack">
          {rack.map((id, i) => {
            const tile = id ? tileById.get(id) : null;
            const hidden = drag?.moved && drag.id === id;
            return (
              <div key={i} className="oslot" data-drop={`slot:${i}`} onClick={() => !tile && onSlotTap(i)}>
                {tile && !hidden && (
                  <span
                    className={`oslot__tile ${selected.includes(tile.id) ? 'is-selected' : ''} ${state.mustUse === tile.id ? 'is-must' : ''}`}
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
          <button className="btn btn--ghost" onClick={() => setRack(arrange101(myHand, state))}>
            {t('okey.arrangeRuns')}
          </button>
          <button className="btn btn--ghost" onClick={() => setRack(arrangePairs101(myHand, state))}>
            {t('okey.arrangePairs')}
          </button>
          {inPlay && !opened && openMelds && (
            <button className={`btn ${openMelds.ok ? 'btn--gold' : 'btn--ghost'}`} onClick={() => doOpen('melds')}>
              {t('o101.open', { n: rackPoints })}
            </button>
          )}
          {inPlay && !opened && openPairs && pairSegs.length >= 5 && (
            <button className={`btn ${openPairs.ok ? 'btn--gold' : 'btn--ghost'}`} onClick={() => doOpen('pairs')}>
              {t('o101.openPairs', { n: pairSegs.length })}
            </button>
          )}
          {canLaySelected && (
            <button className="btn btn--gold" onClick={doLay}>
              {t('o101.lay')}
            </button>
          )}
          {inPlay && state.mustUse && !state.laidThisTurn && (
            <button className="btn btn--ghost" onClick={() => update(returnDiscard(state, ME))}>
              {t('o101.return')}
            </button>
          )}
          {inPlay && one && !state.mustUse && (
            <button className={`btn ${penaltyIfDiscard ? 'btn--danger' : ''}`} onClick={() => doDiscard(one.id)}>
              {myHand.length === 1 ? t('okey.finish') : penaltyIfDiscard ? t('o101.discardPenalty') : t('okey.discard')}
            </button>
          )}
        </div>
      </section>

      {dragTile && (
        <div className="odrag" style={{ transform: `translate(${drag!.x}px, ${drag!.y}px)` }}>
          <TileView tile={dragTile} okey={state.okey} />
        </div>
      )}

      {(state.phase === 'handOver' || state.phase === 'gameOver') && result && (
        <Modal title={state.phase === 'gameOver' ? t('okey.gameOver') : t('okey.handOver', { n: state.handNo })}>
          <p className={`result ${result.winner === ME || (config.teams && result.winner === partnerOf(ME)) ? 'result--win' : 'result--lose'}`}>
            {result.winner === null ? t('o101.pileOut') : result.winner === ME ? t('okey.youFinished') : t('okey.finishedBy', { name: names[result.winner] })}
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
              {config.teams
                ? state.winner % 2 === ME % 2
                  ? t('o101.teamWon')
                  : t('o101.teamLost')
                : state.winner === ME
                  ? t('okey.youWonGame')
                  : t('okey.wonGame', { name: names[state.winner] })}
            </p>
          )}
          <div className="modal__actions">
            {state.phase === 'gameOver' ? (
              <>
                <button className="btn btn--ghost" onClick={onExit}>
                  {t('common.backToMenu')}
                </button>
                <button className="btn" onClick={() => update(newGame(config, cryptoRng))}>
                  {t('pisti.playAgain')}
                </button>
              </>
            ) : (
              <button className="btn" onClick={() => update(nextHand(state, cryptoRng))}>
                {t('pisti.nextHand')}
              </button>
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
