// Bota karsi pratik: kurallar telefonda calisir, masa PistiBoard ile cizilir.
import { CoachNote } from '../../ui/CoachNote';
import { BotTalk, personaName } from '../../ui/BotTalk';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng } from '../cards';
import { newGame, nextHand, playCard, type PistiConfig, type PistiState } from './engine';
import { chooseCard } from './bot';
import { Coach, type Hint } from '../../progress/Coach';
import { useGameSounds } from '../../ui/useGameSounds';
import { PistiBoard, type PistiView } from './PistiBoard';
import { useBugSnapshot } from '../../debug/bugs';
import { ROBOT } from '../../debug/robot';

const MY_SEAT = 0;
const BOT_NAMES = [personaName(0), personaName(1), personaName(2)];

/** Motor durumunu ekrandaki gorunume cevirir (kapali kartlar gizli). */
export function toView(s: PistiState, prev: PistiState | null, seat: number): PistiView {
  const ev = s.lastEvent;
  return {
    config: s.config,
    pile: s.pile.map((c, i) => (i < s.pileHidden ? null : c)),
    deckCount: s.deck.length,
    handCounts: s.hands.map((h) => h.length),
    capturedCounts: s.captured.map((c) => c.length),
    pistiPoints: s.pistiPoints,
    totals: s.totals,
    turn: s.turn,
    phase: s.phase,
    handNo: s.handNo,
    moves: s.moves,
    lastEvent: ev ? { type: ev.type, seat: ev.seat, card: ev.card, pisti: ev.pisti, takenVisible: ev.taken?.slice(prev?.pileHidden ?? 0) } : null,
    lastHandScores: s.lastHandScores,
    winnerSide: s.winnerSide,
    myHand: s.hands[seat],
  };
}

interface Props {
  config: PistiConfig;
  onExit: () => void;
}

export default function PistiGame({ config, onExit }: Props) {
  const { t } = useTranslation();
  const [state, setState] = useState<PistiState>(() => newGame(config, cryptoRng, config.players - 1));
  // 🐞 test donemi: hata bildiriminde o anki oyun durumu
  useBugSnapshot(() => ({ game: 'pisti', mode: 'bot', state }));
  useGameSounds('pisti', state, MY_SEAT);
  const prevRef = useRef<PistiState | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const n = config.players;
  const names = useMemo(() => [t('pisti.you'), ...BOT_NAMES.slice(0, n - 1)], [t, n]);
  const bots = useMemo(() => names.map((_, i) => i !== MY_SEAT), [names]);

  const apply = (seat: number, cardId: string) => {
    const prev = stateRef.current;
    if (prev.phase !== 'playing' || prev.turn !== seat) return;
    prevRef.current = prev;
    const next = playCard(prev, seat, cardId);
    stateRef.current = next;
    setState(next);
  };

  // Oyun botu: oyuncu oyunu bota devrettiyse onun yerine de bot oynar (oyun bitince kapanir)
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (state.phase === 'gameOver') setAuto(false);
  }, [state.phase]);
  // Bot hamleleri
  useEffect(() => {
    if (state.phase !== 'playing' || (state.turn === MY_SEAT && !ROBOT && !auto)) return;
    const seat = state.turn;
    const id = window.setTimeout(() => apply(seat, chooseCard(stateRef.current, seat, cryptoRng, 'normal').id), 650 + Math.random() * 500);
    return () => window.clearTimeout(id);
  }, [state, auto]);

  const view = useMemo(() => toView(state, prevRef.current, MY_SEAT), [state]);
  // Koc notu icin: yaptigim pisti sayisi (yeni oyunda sifirlanir)
  const tally = useRef({ pisti: 0, seen: new Set<string>(), last: 0 });
  if (state.handNo < tally.current.last) tally.current = { pisti: 0, seen: new Set(), last: 0 };
  tally.current.last = state.handNo;
  const pk = `${state.handNo}-${view.moves}`;
  if (view.lastEvent?.pisti && view.lastEvent.seat === MY_SEAT && !tally.current.seen.has(pk)) {
    tally.current.seen.add(pk);
    tally.current.pisti++;
  }

  const hint = (): Hint | null => {
    const s = stateRef.current;
    if (s.phase !== 'playing' || s.turn !== MY_SEAT) return null;
    const c = chooseCard(s, MY_SEAT, cryptoRng, 'normal');
    const top = s.pile[s.pile.length - 1];
    const card = `${c.rank}${{ S: '♠', H: '♥', D: '♦', C: '♣' }[c.suit]}`;
    if (top && s.pile.length === 1 && top.rank === c.rank) return { key: 'pistiNow', params: { card } };
    if (top && top.rank === c.rank) return { key: 'pistiTake', params: { card } };
    if (top && c.rank === 'J') return { key: 'pistiJack', params: { card } };
    return { key: 'pistiSafe', params: { card } };
  };

  return (
    <>
    <Coach game="pisti" hint={hint} />
    <BotTalk
      bots={bots.flatMap((b, i) => (b ? [i] : []))}
      turn={state.turn}
      ev={
        view.lastEvent?.pisti
          ? { id: `p${view.moves}`, big: view.lastEvent.seat }
          : state.phase === 'gameOver' && state.winnerSide !== null
            ? { id: 'over', winner: state.winnerSide }
            : null
      }
    />
    <PistiBoard
      endNote={
        state.phase === 'gameOver' && (
          <CoachNote
            stats={[
              { key: 'score', value: state.totals.join(' – ') },
              { key: 'pisti', value: tally.current.pisti },
              { key: 'hands', value: state.handNo },
            ]}
            tip={state.winnerSide === 0 ? 'pistiWin' : tally.current.pisti === 0 ? 'pistiWatch' : 'pistiJack'}
          />
        )
      }
      autopilot={{ on: auto, onChange: setAuto }}
      view={view}
      mySeat={MY_SEAT}
      names={names}
      bots={bots}
      onPlay={(id) => apply(MY_SEAT, id)}
      onNextHand={() => setState((s) => nextHand(s, cryptoRng))}
      onRestart={() => {
        prevRef.current = null;
        setState(newGame(config, cryptoRng, config.players - 1));
      }}
      onExit={onExit}
    />
    </>
  );
}
