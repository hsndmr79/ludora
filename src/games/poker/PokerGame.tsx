// Poker: bota karsi pratik. Kurallar telefonda calisir, masa PokerBoard ile cizilir.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng } from '../cards';
import { act, newGame, nextHand, type PokerActionType, type PokerConfig, type PokerState } from './engine';
import { chooseAction, equity } from './bot';
import { PokerBoard, runoutMs } from './PokerBoard';
import { BotTalk, personaName } from '../../ui/BotTalk';
import { CoachNote } from '../../ui/CoachNote';
import { Coach, type Hint } from '../../progress/Coach';
import { useGameSounds } from '../../ui/useGameSounds';
import { useBugSnapshot } from '../../debug/bugs';
import { ROBOT } from '../../debug/robot';
import { formatNumber } from '../../ui/format';

const ME = 0;
/** Botlara karakter adlari; 3'ten fazla bot varsa adin yanina numara eklenir. */
const BOT_EXTRA = ['Recep Abi', 'Selma Hanım'];

export default function PokerGame({ config, onExit }: { config: PokerConfig; onExit: () => void }) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<PokerState>(() => newGame(config, cryptoRng));
  useBugSnapshot(() => ({ game: 'poker', mode: 'bot', state }));
  useGameSounds('poker', state, ME);
  const stateRef = useRef(state);
  stateRef.current = state;
  const P = config.players;
  const names = useMemo(() => [t('pisti.you'), ...Array.from({ length: P - 1 }, (_, i) => (i < 3 ? personaName(i) : BOT_EXTRA[i - 3]))], [t, P]);
  const bots = useMemo(() => names.map((_, i) => i !== ME), [names]);
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (state.phase === 'gameOver') setAuto(false);
  }, [state.phase]);

  const apply = (fn: (s: PokerState) => PokerState) => {
    try {
      const next = fn(stateRef.current);
      stateRef.current = next;
      setState(next);
    } catch {
      /* gecersiz hamle */
    }
  };

  // All-in sonrasi kartlar tek tek acilir: yeni el o kadar gec baslar
  const boardBefore = useRef(0);
  useEffect(() => {
    if (state.phase === 'betting') boardBefore.current = state.board.length;
  }, [state]);

  // Bot hamleleri; el bitince 4 sn sonra yeni el (ben oyundan dustuysem de devam eder)
  useEffect(() => {
    const s = state;
    if (s.phase === 'gameOver') return;
    if (s.phase === 'handOver') {
      const id = window.setTimeout(() => apply((x) => (x.phase === 'handOver' ? nextHand(x, cryptoRng) : x)), 4200 + (s.result?.showdown ? runoutMs(boardBefore.current, s.board.length) : 0));
      return () => window.clearTimeout(id);
    }
    if (s.turn === ME && !ROBOT && !auto) return;
    const seat = s.turn;
    const wait = (s.lastEvent?.type === 'deal' ? 900 : 0) + 650 + Math.random() * 700;
    const id = window.setTimeout(() => {
      const cur = stateRef.current;
      if (cur.phase !== 'betting' || cur.turn !== seat) return;
      const m = chooseAction(cur, seat, cryptoRng);
      apply((x) => act(x, seat, m.type, m.amount));
    }, wait);
    return () => window.clearTimeout(id);
  }, [state, auto]);

  // Koc notu icin: kazandigim el sayisi ve en buyuk pot
  const tally = useRef({ won: 0, biggest: 0, seen: 0 });
  if (state.handNo === 1 && state.phase === 'betting' && tally.current.seen > 1) tally.current = { won: 0, biggest: 0, seen: 0 };
  if (state.result && state.phase !== 'betting' && tally.current.seen !== state.handNo) {
    tally.current.seen = state.handNo;
    const mine = state.result.net[ME];
    if (mine > 0) {
      tally.current.won++;
      tally.current.biggest = Math.max(tally.current.biggest, mine);
    }
  }

  const hint = (): Hint | null => {
    const s = stateRef.current;
    if (s.phase !== 'betting' || s.turn !== ME) return null;
    const opps = s.folded.filter((f, i) => i !== ME && !f && !s.out[i]).length;
    const e = Math.round(equity(s.hole[ME], s.board, opps, cryptoRng, 300) * 100);
    const m = chooseAction(s, ME, cryptoRng);
    return { key: `poker_${m.type}`, params: { p: e } };
  };

  return (
    <>
      <Coach game="poker" hint={hint} />
      <BotTalk
        bots={names.map((_, i) => i).filter((i) => i !== ME && i <= 3)}
        turn={state.turn}
        ev={
          state.phase !== 'betting' && state.result
            ? { id: `h${state.handNo}`, winner: state.result.pots[0]?.winners[0] ?? null }
            : state.lastEvent?.type === 'allin'
              ? { id: `a${state.moves}`, big: state.lastEvent.seat }
              : null
        }
      />
      <PokerBoard
        state={state}
        mySeat={ME}
        names={names}
        bots={bots}
        autopilot={{ on: auto, onChange: setAuto }}
        onAction={(type: PokerActionType, amount?: number) => apply((s) => act(s, ME, type, amount))}
        onNextHand={() => apply((s) => nextHand(s, cryptoRng))}
        onRestart={() => apply(() => newGame(config, cryptoRng))}
        onExit={onExit}
        endNote={
          <CoachNote
            stats={[
              { key: 'chips', value: formatNumber(state.stacks[ME], i18n.language) },
              { key: 'handsWon', value: tally.current.won },
              { key: 'biggestPot', value: formatNumber(tally.current.biggest, i18n.language) },
            ]}
            tip={state.winner === ME ? 'pokerWin' : tally.current.won < state.handNo / 6 ? 'pokerTight' : 'pokerPosition'}
          />
        }
      />
    </>
  );
}
