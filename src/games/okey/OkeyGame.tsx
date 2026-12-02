import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng } from '../cards';
import { Modal } from '../../ui/Modal';
import { formatNumber } from '../../ui/format';
import {
  canShowIndicator,
  discard,
  draw,
  finish,
  finishKindIf,
  newGame,
  nextHand,
  prevSeat,
  showIndicator,
  takeableDiscard,
  type FinishKind,
  type OkeyConfig,
  type OkeyState,
} from './engine';
import { botShouldShow, chooseDiscard, chooseDraw } from './bot';
import { arrangePairs, arrangeRuns, COLS, SLOTS, syncRack, type Rack } from './rack';
import { TileView } from './TileView';
import './okey.css';

const ME = 0;
const BOT_NAMES = ['Mira', 'Kaan', 'Leo'];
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

interface Props {
  config: OkeyConfig;
  onExit: () => void;
}

export default function OkeyGame({ config, onExit }: Props) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<OkeyState>(() => newGame(config, cryptoRng));
  const [rack, setRack] = useState<Rack>(() => Array(SLOTS).fill(null));
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const toastKey = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  const names = useMemo(() => [t('okey.you'), ...BOT_NAMES], [t]);
  const canak = config.mode === 'canak';
  const myHand = state.hands[ME];
  const tileById = useMemo(() => new Map(myHand.map((x) => [x.id, x])), [myHand]);

  const say = useCallback((text: string) => setToast({ key: ++toastKey.current, text }), []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast((x) => (x?.key === toast.key ? null : x)), 2400);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Yeni elde ıstakayi otomatik seriye diz
  useEffect(() => {
    setRack(arrangeRuns(stateRef.current.hands[ME], stateRef.current.okey));
    setSelected(null);
  }, [state.handNo]);

  // Eldeki degisiklikleri ıstakaya yansit
  useEffect(() => {
    setRack((r) => syncRack(r, myHand));
  }, [myHand]);

  const update = useCallback(
    (next: OkeyState) => {
      const prev = stateRef.current;
      stateRef.current = next;
      setState(next);
      const ev = next.lastEvent;
      if (ev && ev !== prev.lastEvent && ev.type === 'show') {
        say(t('okey.shown', { name: names[ev.seat] }));
      }
    },
    [names, say, t],
  );

  // Botlar
  useEffect(() => {
    const s = state;
    if (s.turn === ME || s.phase === 'handOver' || s.phase === 'gameOver') return;
    const seat = s.turn;
    const id = window.setTimeout(
      () => {
        let cur = stateRef.current;
        if (cur.turn !== seat) return;
        if (botShouldShow(cur, seat)) cur = showIndicator(cur, seat);
        if (cur.phase === 'draw') {
          const from = takeableDiscard(cur, seat) ? chooseDraw(cur, seat, cryptoRng) : 'pile';
          update(draw(cur, seat, from));
          return;
        }
        const d = chooseDiscard(cur, seat, cryptoRng);
        update(d.finish ? finish(cur, seat, d.tileId) : discard(cur, seat, d.tileId));
      },
      s.phase === 'draw' ? 550 : 750,
    );
    return () => window.clearTimeout(id);
  }, [state, update]);

  const myTurn = state.turn === ME && (state.phase === 'draw' || state.phase === 'discard');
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
    update(draw(state, ME, from));
  };
  const doDiscard = (id: string) => {
    if (!canDiscard) return;
    setSelected(null);
    update(discard(state, ME, id));
  };
  const doFinish = (id: string) => {
    if (!canDiscard) return;
    if (!finishKindIf(state, ME, id)) {
      say(t('okey.notComplete'));
      return;
    }
    setSelected(null);
    update(finish(state, ME, id));
  };

  // ---------- Surukle-birak (pointer) ----------
  const onTileDown = (e: RPointerEvent, id: string, fromSlot: number) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag({ id, fromSlot, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false });
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 8;
    setDrag({ ...drag, x: e.clientX, y: e.clientY, moved });
  };
  const onUp = (e: RPointerEvent) => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) {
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
    if (state.turn !== ME) return t('okey.waiting', { name: names[state.turn] });
    if (state.phase === 'draw') return t('okey.drawHint');
    if (anyFinish) return t('okey.canFinish');
    return selected ? t('okey.discardHint2') : t('okey.discardHint');
  })();

  const result = state.result;
  const dragTile = drag?.moved ? tileById.get(drag.id) : null;

  return (
    <div className={`okey ${drag?.moved ? 'is-dragging' : ''}`} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}>
      <header className="gbar">
        <button className="iconbtn" onClick={() => setConfirmExit(true)} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="gbar__scores">
          <div className="gbar__target">{canak ? t('okey.modeCanak') : t('okey.modeClassic')}</div>
          <div className="gbar__target">{t('okey.handNo', { n: state.handNo })}</div>
        </div>
        <button className="iconbtn" onClick={() => setShowHelp(true)} aria-label={t('common.howToPlay')}>
          ?
        </button>
      </header>

      <section className="otable-wrap">
        <div className="otable">
          {/* Rakipler */}
          {[1, 2, 3].map((seat) => (
            <div key={seat} className={`oseat oseat--${POS[seat]} ${state.turn === seat ? 'is-turn' : ''}`}>
              <div className={`plate ${state.turn === seat ? 'plate--active' : ''}`}>
                <span className={`avatar ${state.turn === seat ? 'avatar--turn' : ''}`}>{names[seat].slice(0, 1)}</span>
                <span className="plate__meta">
                  <span className="plate__name">
                    {names[seat]} <em className="botbadge">{t('common.bot')}</em>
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
                  className={`odiscard odiscard--${CORNER[seat]} ${active ? 'is-active' : ''}`}
                  data-drop={mine ? 'discard' : undefined}
                  onClick={() => {
                    if (takeable) doDraw('discard');
                    else if (mine && selected) doDiscard(selected);
                  }}
                >
                  {top ? <TileView key={top.id} tile={top} okey={state.okey} className={`odrop-${POS[seat]}`} /> : <span className="odiscard__empty">{mine ? t('okey.discardHere') : ''}</span>}
                  {pile.length > 1 && <span className="odiscard__count">{pile.length}</span>}
                </div>
              );
            })}

            {/* Orta: deste + gosterge (+ canak) */}
            <div className="ocenter" data-drop="finish">
              <button className={`opile ${canDraw ? 'is-active' : ''}`} onClick={() => doDraw('pile')} disabled={!canDraw} aria-label={t('okey.pile')}>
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
              {canak && (
                <div className="ocanak" aria-label={t('okey.pot')}>
                  <span className="ocanak__bowl" aria-hidden="true" />
                  <span className="ocanak__label">{t('okey.pot')}</span>
                  <span className="ocanak__val">{formatNumber(state.pot, i18n.language)}</span>
                </div>
              )}
              {canDiscard && anyFinish && <span className="ofinish-hint">{t('okey.dropToFinish')}</span>}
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
            <span className={`avatar ${state.turn === ME ? 'avatar--turn' : ''}`}>{names[ME].slice(0, 1)}</span>
            <span className="plate__meta">
              <span className="plate__name">{names[ME]}</span>
              <span className="plate__stat">{canak ? `${formatNumber(state.chips[ME], i18n.language)} ${t('okey.chips')}` : t('okey.pointsN', { n: state.points[ME] })}</span>
            </span>
          </div>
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
          <button className="btn btn--ghost" onClick={() => setRack(arrangeRuns(myHand, state.okey))}>
            {t('okey.arrangeRuns')}
          </button>
          <button className="btn btn--ghost" onClick={() => setRack(arrangePairs(myHand, state.okey))}>
            {t('okey.arrangePairs')}
          </button>
          {canShowIndicator(state, ME) && (
            <button className="btn btn--gold" onClick={() => update(showIndicator(state, ME))}>
              {t('okey.show')}
            </button>
          )}
          {canDiscard && selected && (
            <button className={`btn ${finishKind ? 'btn--gold' : ''}`} onClick={() => (finishKind ? doFinish(selected) : doDiscard(selected))}>
              {finishKind ? t('okey.finish') : t('okey.discard')}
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
          <p className={`result ${result.winner === ME ? 'result--win' : 'result--lose'}`}>
            {result.winner === null ? t('okey.drawHand') : result.winner === ME ? t('okey.youFinished') : t('okey.finishedBy', { name: names[result.winner] })}
          </p>
          {result.kind !== 'draw' && <p className="okind">{t(`okey.kind.${result.kind}`)}</p>}
          {canak && result.potWon > 0 && <p className="okind okind--pot">{t('okey.potWon', { name: names[result.winner!], n: formatNumber(result.potWon, i18n.language) })}</p>}
          <table className="scoretable">
            <tbody>
              {names.map((n, i) => (
                <tr key={i}>
                  <td>{n}</td>
                  <td>{result.pointDeltas[i] ? result.pointDeltas[i] : '–'}</td>
                  <td>{t('okey.pointsN', { n: state.points[i] })}</td>
                  {canak && <td>{formatNumber(state.chips[i], i18n.language)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {state.phase === 'gameOver' && state.winner !== null && (
            <p className={`result ${state.winner === ME ? 'result--win' : 'result--lose'}`}>{state.winner === ME ? t('okey.youWonGame') : t('okey.wonGame', { name: names[state.winner] })}</p>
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

