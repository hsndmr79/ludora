// Batak: bota karsi pratik. Kurallar telefonda calisir, masa BatakBoard ile cizilir.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng, type Suit } from '../cards';
import { chooseTrump, newGame, nextHand, placeBid, playCard, type BatakConfig, type BatakState } from './engine';
import { chooseBid, chooseCard, chooseTrumpSuit } from './bot';
import { BatakBoard } from './BatakBoard';
import { BotTalk, personaName } from '../../ui/BotTalk';
import { CoachNote } from '../../ui/CoachNote';
import { Coach, type Hint } from '../../progress/Coach';
import { useGameSounds } from '../../ui/useGameSounds';
import { useBugSnapshot } from '../../debug/bugs';
import { ROBOT } from '../../debug/robot';

const ME = 0;
const SUIT_SYM: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };

export default function BatakGame({ config, onExit }: { config: BatakConfig; onExit: () => void }) {
  const { t } = useTranslation();
  const [state, setState] = useState<BatakState>(() => newGame(config, cryptoRng));
  useBugSnapshot(() => ({ game: 'batak', mode: 'bot', state }));
  useGameSounds('batak', state, ME);
  const stateRef = useRef(state);
  stateRef.current = state;
  const names = useMemo(() => [t('pisti.you'), personaName(0), personaName(1), personaName(2)], [t]);
  const bots = [false, true, true, true];
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (state.phase === 'gameOver') setAuto(false);
  }, [state.phase]);

  const apply = (fn: (s: BatakState) => BatakState) => {
    try {
      const next = fn(stateRef.current);
      stateRef.current = next;
      setState(next);
    } catch {
      /* gecersiz hamle: yok sayilir */
    }
  };

  // Bot hamleleri (el tamamlaninca kartlar gorunsun diye biraz beklenir)
  useEffect(() => {
    const s = state;
    if (s.phase === 'handOver' || s.phase === 'gameOver') return;
    if (s.turn === ME && !ROBOT && !auto) return;
    const seat = s.turn;
    const wait = (s.lastEvent?.type === 'trick' ? 1500 : 0) + (s.phase === 'play' ? 600 : 800) + Math.random() * 450;
    const id = window.setTimeout(() => {
      const cur = stateRef.current;
      if (cur.turn !== seat) return;
      if (cur.phase === 'bid') apply((x) => placeBid(x, seat, chooseBid(x, seat, cryptoRng)));
      else if (cur.phase === 'trump') apply((x) => chooseTrump(x, seat, chooseTrumpSuit(x, seat)));
      else if (cur.phase === 'play') apply((x) => playCard(x, seat, chooseCard(x, seat, cryptoRng).id));
    }, wait);
    return () => window.clearTimeout(id);
  }, [state, auto]);

  // Koc notu icin: tuttugum / battigim ihaleler
  const tally = useRef({ made: 0, sank: 0, seen: 0 });
  if (state.handNo === 1 && state.phase === 'bid') tally.current = { made: 0, sank: 0, seen: 0 };
  if (state.lastHand && (state.phase === 'handOver' || state.phase === 'gameOver') && tally.current.seen !== state.handNo) {
    tally.current.seen = state.handNo;
    if (state.lastHand.bidder === ME) tally.current[state.lastHand.made ? 'made' : 'sank']++;
  }

  const hint = (): Hint | null => {
    const s = stateRef.current;
    if (s.turn !== ME) return null;
    if (s.phase === 'bid') {
      const b = chooseBid(s, ME, () => 0.5);
      return b ? { key: 'batakBid', params: { n: b } } : { key: 'batakPass' };
    }
    if (s.phase === 'trump') return { key: 'batakTrump', params: { suit: SUIT_SYM[chooseTrumpSuit(s, ME)] } };
    if (s.phase === 'play') {
      const c = chooseCard(s, ME, () => 0.5);
      return { key: 'batakCard', params: { card: `${c.rank}${SUIT_SYM[c.suit]}` } };
    }
    return null;
  };

  return (
    <>
      <Coach game="batak" hint={hint} />
      <BotTalk
        bots={[1, 2, 3]}
        turn={state.turn}
        ev={
          state.phase === 'handOver' || state.phase === 'gameOver'
            ? { id: `h${state.handNo}`, winner: state.lastHand?.made ? state.lastHand.bidder : null }
            : state.lastEvent?.type === 'trick' && state.lastHand === null && state.tricks[state.lastEvent.seat] >= 4
              ? { id: `t${state.moves}`, big: state.lastEvent.seat }
              : null
        }
      />
      <BatakBoard
        state={state}
        mySeat={ME}
        names={names}
        bots={bots}
        autopilot={{ on: auto, onChange: setAuto }}
        onBid={(n) => apply((s) => placeBid(s, ME, n))}
        onTrump={(suit) => apply((s) => chooseTrump(s, ME, suit))}
        onPlay={(id) => apply((s) => playCard(s, ME, id))}
        onNextHand={() => apply((s) => nextHand(s, cryptoRng))}
        onRestart={() => apply(() => newGame(config, cryptoRng))}
        onExit={onExit}
        endNote={
          state.phase === 'gameOver' && (
            <CoachNote
              stats={[
                { key: 'score', value: state.scores[ME] },
                { key: 'bidsMade', value: `${tally.current.made}/${tally.current.made + tally.current.sank}` },
                { key: 'hands', value: state.handNo },
              ]}
              tip={state.winner === ME ? 'batakWin' : tally.current.sank > tally.current.made ? 'batakBidLow' : 'batakTrump'}
            />
          )
        }
      />
    </>
  );
}
