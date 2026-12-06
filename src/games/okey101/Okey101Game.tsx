// Bota karsi 101 Okey: kurallar telefonda, masa Okey101Board ile cizilir.
import { CoachNote } from '../../ui/CoachNote';
import { BotTalk, personaName } from '../../ui/BotTalk';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng } from '../cards';
import { isJoker } from '../okey/tiles';
import { attach, discard, drawPile, layMeld, layMelds, newGame, nextHand, open, returnDiscard, swapOkey, takeDiscard, type Okey101Config, type Okey101State } from './engine';
import { planDraw, planPlay, type BotAction } from './bot';
import { Coach, type Hint } from '../../progress/Coach';
import { useGameSounds } from '../../ui/useGameSounds';
import { Okey101Board } from './Okey101Board';
import { useBugSnapshot } from '../../debug/bugs';
import { ROBOT } from '../../debug/robot';

const ME = 0;
const BOT_NAMES = [personaName(0), personaName(1), personaName(2)];

export function apply101(s: Okey101State, seat: number, a: BotAction): Okey101State {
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
    case 'layMany':
      return layMelds(s, seat, a.groups);
    case 'attach':
      return attach(s, seat, a.tileId, a.meldId);
    case 'swap':
      return swapOkey(s, seat, a.tileId, a.meldId);
    case 'discard':
      return discard(s, seat, a.tileId);
  }
}

interface Props {
  config: Okey101Config;
  onExit: () => void;
}

export default function Okey101Game({ config, onExit }: Props) {
  const { t } = useTranslation();
  const [state, setState] = useState<Okey101State>(() => newGame(config, cryptoRng));
  // 🐞 test donemi: hata bildiriminde o anki oyun durumu
  useBugSnapshot(() => ({ game: 'okey101', mode: 'bot', state }));
  useGameSounds('okey101', state, ME);
  const stateRef = useRef(state);
  stateRef.current = state;
  const botQueue = useRef<BotAction[]>([]);
  const names = useMemo(() => [t('okey.you'), ...BOT_NAMES], [t]);
  const bots = [false, true, true, true];

  const update = (next: Okey101State) => {
    stateRef.current = next;
    setState(next);
  };

  // Oyun botu: oyuncu oyunu bota devrettiyse onun yerine de bot oynar (oyun bitince kapanir)
  // Koc notu icin: kazandigim el sayisi (yeni oyunda sifirlanir)
  const tally = useRef({ hands: 0, seen: new Set<number>(), last: 0 });
  if (state.handNo < tally.current.last) tally.current = { hands: 0, seen: new Set(), last: 0 };
  tally.current.last = state.handNo;
  if (state.result && !tally.current.seen.has(state.handNo)) {
    tally.current.seen.add(state.handNo);
    if (state.result.winner === ME || (config.teams && state.result.winner !== null && state.result.winner % 2 === ME % 2)) tally.current.hands++;
  }
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (state.phase === 'gameOver') setAuto(false);
  }, [state.phase]);
  // Botlar
  useEffect(() => {
    const s = state;
    if ((s.turn === ME && !ROBOT && !auto) || s.phase === 'handOver' || s.phase === 'gameOver') {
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
            update(apply101(cur, seat, planDraw(cur, seat)));
            return;
          }
          if (!botQueue.current.length) botQueue.current = planPlay(cur, seat, cryptoRng);
          const a = botQueue.current.shift();
          if (!a) return;
          if (a.type === 'return') botQueue.current = [];
          update(apply101(cur, seat, a));
        } catch {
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
  }, [state, auto]);

  const hint = (): Hint | null => {
    const s = stateRef.current;
    if (s.turn !== ME || s.phase === 'handOver' || s.phase === 'gameOver') return null;
    try {
      if (s.phase === 'draw') return { key: planDraw(s, ME).type === 'take' ? 'o101Take' : 'o101Draw' };
      const a = planPlay(s, ME, cryptoRng)[0];
      if (!a) return null;
      if (a.type === 'open') return { key: a.kind === 'pairs' ? 'o101OpenPairs' : 'o101Open' };
      if (a.type === 'lay') return { key: 'o101Lay' };
      if (a.type === 'attach') return { key: 'o101Attach' };
      if (a.type === 'discard') {
        const tile = s.hands[ME].find((x) => x.id === a.tileId);
        return { key: 'o101Discard', params: { tile: tile ? (tile.fake ? '★' : tile.num) : '?' } };
      }
      return { key: 'o101Think' };
    } catch {
      return null;
    }
  };

  return (
    <>
    <Coach game="okey101" hint={hint} />
    <BotTalk bots={[1, 2, 3]} turn={state.turn} ev={state.result ? { id: `h${state.handNo}`, winner: state.result.winner } : null} />
    <Okey101Board
      endNote={
        state.phase === 'gameOver' && (
          <CoachNote
            stats={[
              { key: 'handsWon', value: `${tally.current.hands}/${state.handNo}` },
              { key: 'score101', value: state.scores[ME] },
            ]}
            tip={
              state.winner !== null && (config.teams ? state.winner % 2 === ME % 2 : state.winner === ME)
                ? 'o101Win'
                : state.penalties[ME] > 0
                  ? 'o101Penalty'
                  : 'o101Open'
            }
          />
        )
      }
      autopilot={{ on: auto, onChange: setAuto }}
      state={state}
      me={ME}
      names={names}
      bots={bots}
      onAction={(a) => {
        try {
          update(apply101(stateRef.current, ME, a));
        } catch {
          /* gecersiz hamle: masa degismez */
        }
      }}
      onNextHand={() => update(nextHand(stateRef.current, cryptoRng))}
      onRestart={() => update(newGame(config, cryptoRng))}
      onExit={onExit}
    />
    </>
  );
}
