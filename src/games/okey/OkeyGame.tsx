// Bota karsi Okey / Canak Okey: kurallar telefonda, masa OkeyBoard ile cizilir.
import { CoachNote } from '../../ui/CoachNote';
import { BotTalk, personaName } from '../../ui/BotTalk';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng } from '../cards';
import { discard, draw, finish, newGame, nextHand, showIndicator, takeableDiscard, type OkeyConfig, type OkeyState } from './engine';
import { botShouldShow, chooseDiscard, chooseDraw } from './bot';
import { Coach, type Hint } from '../../progress/Coach';
import { useGameSounds } from '../../ui/useGameSounds';
import { OkeyBoard } from './OkeyBoard';
import { useBugSnapshot } from '../../debug/bugs';
import { ROBOT } from '../../debug/robot';

const ME = 0;
const BOT_NAMES = [personaName(0), personaName(1), personaName(2)];

interface Props {
  config: OkeyConfig;
  onExit: () => void;
}

export default function OkeyGame({ config, onExit }: Props) {
  const { t } = useTranslation();
  const [state, setState] = useState<OkeyState>(() => newGame(config, cryptoRng));
  // 🐞 test donemi: hata bildiriminde o anki oyun durumu
  useBugSnapshot(() => ({ game: 'okey', mode: 'bot', state }));
  useGameSounds('okey', state, ME);
  const stateRef = useRef(state);
  stateRef.current = state;
  const names = useMemo(() => [t('okey.you'), ...BOT_NAMES], [t]);
  const bots = [false, true, true, true];

  const update = (next: OkeyState) => {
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
    if (state.result.winner === ME) tally.current.hands++;
  }
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (state.phase === 'gameOver') setAuto(false);
  }, [state.phase]);
  // Botlar
  useEffect(() => {
    const s = state;
    if ((s.turn === ME && !ROBOT && !auto) || s.phase === 'handOver' || s.phase === 'gameOver') return;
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
  }, [state, auto]);

  const hint = (): Hint | null => {
    const s = stateRef.current;
    if (s.turn !== ME || s.phase === 'handOver' || s.phase === 'gameOver') return null;
    if (s.phase === 'draw') return { key: takeableDiscard(s, ME) && chooseDraw(s, ME, cryptoRng) === 'discard' ? 'okeyTake' : 'okeyPile' };
    const d = chooseDiscard(s, ME, cryptoRng);
    const tile = s.hands[ME].find((x) => x.id === d.tileId);
    const name = tile ? (tile.fake ? '★' : `${tile.num}`) : '?';
    return { key: d.finish ? 'okeyFinish' : 'okeyDiscard', params: { tile: name, color: tile ? tile.color : 0 } };
  };

  return (
    <>
    <Coach game="okey" hint={hint} />
    <BotTalk bots={[1, 2, 3]} turn={state.turn} ev={state.result ? { id: `h${state.handNo}`, winner: state.result.winner } : null} />
    <OkeyBoard
      endNote={
        state.phase === 'gameOver' && (
          <CoachNote
            stats={[
              { key: 'handsWon', value: `${tally.current.hands}/${state.handNo}` },
              { key: 'points', value: state.points[ME] },
            ]}
            tip={state.winner === ME ? 'okeyWin' : tally.current.hands === 0 ? 'okeyPairs' : 'okeyWatch'}
          />
        )
      }
      autopilot={{ on: auto, onChange: setAuto }}
      state={state}
      me={ME}
      names={names}
      bots={bots}
      onDraw={(from) => update(draw(stateRef.current, ME, from))}
      onDiscard={(id) => update(discard(stateRef.current, ME, id))}
      onFinish={(id) => update(finish(stateRef.current, ME, id))}
      onShow={() => update(showIndicator(stateRef.current, ME))}
      onNextHand={() => update(nextHand(stateRef.current, cryptoRng))}
      onRestart={() => update(newGame(config, cryptoRng))}
      onExit={onExit}
    />
    </>
  );
}
