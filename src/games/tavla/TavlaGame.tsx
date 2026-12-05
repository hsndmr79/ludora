// Bota karsi Tavla: kurallar telefonda calisir, tahta TavlaBoard ile cizilir.
import { CoachNote } from '../../ui/CoachNote';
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
  const prevPhase = useRef(state.phase);
  const [talk, setTalk] = useState<TalkEvent | null>(null);
  // Koc notu icin sayaclar (yeni macta sifirlanir)
  const tally = useRef({ hitsBy: 0, hitsOn: 0, doubles: 0, game: state.gameNo });
  useEffect(() => {
    if (state.gameNo < tally.current.game) tally.current = { hitsBy: 0, hitsOn: 0, doubles: 0, game: state.gameNo };
    tally.current.game = state.gameNo;
    const pb = prevBar.current;
    prevBar.current = state.bar;
    const pp = prevPhase.current;
    prevPhase.current = state.phase;
    if (pp === 'rolling' && state.phase === 'moving' && state.turn === ME && state.rolled.length === 2 && state.rolled[0] === state.rolled[1]) tally.current.doubles++;
    if (state.bar[ME] > pb[ME]) tally.current.hitsOn++;
    if (state.bar[BOT_P] > pb[BOT_P]) tally.current.hitsBy++;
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
      endNote={
        state.phase === 'matchOver' && (
          <CoachNote
            stats={[
              { key: 'score', value: `${state.score[ME]} – ${state.score[BOT_P]}` },
              { key: 'hits', value: tally.current.hitsBy },
              { key: 'hitTaken', value: tally.current.hitsOn },
              { key: 'doubles', value: tally.current.doubles },
            ]}
            tip={
              tally.current.hitsOn >= tally.current.hitsBy + 2
                ? 'tavlaBlots'
                : state.matchWinner === ME
                  ? tally.current.hitsBy >= 3
                    ? 'tavlaAggro'
                    : 'tavlaPrime'
                  : 'tavlaRace'
            }
          />
        )
      }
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
