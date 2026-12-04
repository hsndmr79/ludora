// Bota karsi Okey / Canak Okey: kurallar telefonda, masa OkeyBoard ile cizilir.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cryptoRng } from '../cards';
import { discard, draw, finish, newGame, nextHand, showIndicator, takeableDiscard, type OkeyConfig, type OkeyState } from './engine';
import { botShouldShow, chooseDiscard, chooseDraw } from './bot';
import { Coach, type Hint } from '../../progress/Coach';
import { play as sfx } from '../../ui/sfx';
import { OkeyBoard } from './OkeyBoard';
import { useBugSnapshot } from '../../debug/bugs';
import { ROBOT } from '../../debug/robot';

const ME = 0;
const BOT_NAMES = ['Mira', 'Kaan', 'Leo'];

interface Props {
  config: OkeyConfig;
  onExit: () => void;
}

export default function OkeyGame({ config, onExit }: Props) {
  const { t } = useTranslation();
  const [state, setState] = useState<OkeyState>(() => newGame(config, cryptoRng));
  // 🐞 test donemi: hata bildiriminde o anki oyun durumu
  useBugSnapshot(() => ({ game: 'okey', mode: 'bot', state }));
  const stateRef = useRef(state);
  stateRef.current = state;
  const names = useMemo(() => [t('okey.you'), ...BOT_NAMES], [t]);
  const bots = [false, true, true, true];

  const update = (next: OkeyState) => {
    if (next !== stateRef.current) sfx(next.phase === 'handOver' || next.phase === 'gameOver' ? 'win' : 'tile');
    stateRef.current = next;
    setState(next);
  };

  // Botlar
  useEffect(() => {
    const s = state;
    if ((s.turn === ME && !ROBOT) || s.phase === 'handOver' || s.phase === 'gameOver') return;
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
  }, [state]);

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
    <OkeyBoard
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
