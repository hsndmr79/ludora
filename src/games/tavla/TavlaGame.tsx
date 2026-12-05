// Bota karsi Tavla: kurallar telefonda calisir, tahta TavlaBoard ile cizilir.
import { BotTalk, personaName, type TalkEvent } from '../../ui/BotTalk';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng } from '../cards';
import { move, newMatch, nextGame, roll, type Move, type TavlaConfig, type TavlaState } from './engine';
import { chooseSequence } from './bot';
import { Coach, type Hint } from '../../progress/Coach';
import { useGameSounds } from '../../ui/useGameSounds';
import { TavlaBoard } from './TavlaBoard';
import { useBugSnapshot } from '../../debug/bugs';
import { ROBOT } from '../../debug/robot';

const ME = 0 as const;
const BOT_P = 1 as const;

interface Props {
  config: TavlaConfig;
  onExit: () => void;
}

export default function TavlaGame({ config, onExit }: Props) {
  const { t } = useTranslation();
  const [state, setState] = useState<TavlaState>(() => newMatch(config, cryptoRng));
  // 🐞 test donemi: hata bildiriminde o anki oyun durumu
  useBugSnapshot(() => ({ game: 'tavla', mode: 'bot', state }));
  useGameSounds('tavla', state, ME);
  const [undoStack, setUndoStack] = useState<TavlaState[]>([]);
  const botPlan = useRef<Move[] | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const update = (next: TavlaState) => {
    stateRef.current = next;
    setState(next);
  };

  // Oyun botu: oyuncu oyunu bota devrettiyse onun yerine de bot oynar (oyun bitince kapanir)
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (state.phase === 'matchOver') setAuto(false);
  }, [state.phase]);
  // Bot
  useEffect(() => {
    if (state.turn !== BOT_P && !ROBOT && !auto) {
      botPlan.current = null;
      return;
    }
    if (state.phase === 'rolling') {
      botPlan.current = null;
      const id = window.setTimeout(() => update(roll(stateRef.current, cryptoRng)), 750);
      return () => window.clearTimeout(id);
    }
    if (state.phase === 'moving') {
      if (!botPlan.current || botPlan.current.length === 0) botPlan.current = chooseSequence(state, cryptoRng, 'normal');
      const m = botPlan.current.shift();
      if (!m) return;
      const id = window.setTimeout(() => update(move(stateRef.current, m)), state.movesThisTurn.length === 0 ? 900 : 650);
      return () => window.clearTimeout(id);
    }
  }, [state, auto]);

  // Benim turum bitince geri al yigini temizlenir
  useEffect(() => {
    if (state.turn !== ME || state.phase !== 'moving') setUndoStack([]);
  }, [state.turn, state.phase]);

  // Kisilikli bot: pul kirilinca ya da oyun bitince konusur
  const prevBar = useRef(state.bar);
  const [talk, setTalk] = useState<TalkEvent | null>(null);
  useEffect(() => {
    const pb = prevBar.current;
    prevBar.current = state.bar;
    if (state.bar[ME] > pb[ME]) setTalk({ id: `hit${Date.now()}`, big: BOT_P });
    else if (state.bar[BOT_P] > pb[BOT_P]) setTalk({ id: `hit${Date.now()}`, big: ME });
    else if ((state.phase === 'gameOver' || state.phase === 'matchOver') && state.lastResult)
      setTalk({ id: `g${state.gameNo}`, winner: state.lastResult.winner });
  }, [state]);

  const hint = (): Hint | null => {
    const s = stateRef.current;
    if (s.turn !== ME) return null;
    if (s.phase === 'rolling') return { key: 'tavlaRoll' };
    if (s.phase !== 'moving') return null;
    const seq = chooseSequence(s, cryptoRng, 'normal');
    if (!seq.length) return { key: 'tavlaNoMove' };
    const pt = (x: number | string) => (x === 'bar' ? 'Bar' : x === 'off' ? '⇥' : String((x as number) + 1));
    const moves = seq.map((m) => `${pt(m.from)}→${pt(m.to)}`).join(', ');
    return { key: seq.some((m) => m.hit) ? 'tavlaHit' : seq.some((m) => m.to === 'off') ? 'tavlaOff' : 'tavlaMove', params: { moves } };
  };

  return (
    <>
    <Coach game="tavla" hint={hint} />
    <BotTalk bots={[BOT_P]} turn={state.turn} ev={talk} />
    <TavlaBoard
      autopilot={{ on: auto, onChange: setAuto }}
      state={state}
      me={ME}
      names={[t('tavla.you'), personaName(0)]}
      bots={[false, true]}
      onRoll={() => state.turn === ME && state.phase === 'rolling' && update(roll(state, cryptoRng))}
      onMove={(m) => {
        setUndoStack((u) => [...u, state]);
        update(move(state, m));
      }}
      onUndo={() => {
        const prev = undoStack[undoStack.length - 1];
        if (!prev) return;
        setUndoStack((u) => u.slice(0, -1));
        update(prev);
      }}
      canUndo={undoStack.length > 0}
      onNextGame={() => update(nextGame(state, cryptoRng))}
      onRestart={() => update(newMatch(config, cryptoRng))}
      onExit={onExit}
    />
    </>
  );
}
