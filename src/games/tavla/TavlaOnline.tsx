// Cevrimici Tavla: zarlar ve hamleler sunucuda.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../../net/supabase';
import type { RoomLive } from '../../net/rooms';
import type { Move, Player, TavlaState } from './engine';
import { TavlaBoard } from './TavlaBoard';
import { useGameSounds } from '../../ui/useGameSounds';
import { useBugSnapshot } from '../../debug/bugs';
import { useAutopilot } from '../../online/useAutopilot';

interface Props {
  live: RoomLive<TavlaState, null>;
  roomId: string;
  onExit: () => void;
}

export default function TavlaOnline({ live, roomId, onExit }: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  // 🐞 test donemi: hata bildiriminde o anki masa durumu
  useBugSnapshot(() => ({ game: 'tavla', mode: 'online', roomId, state: { version: live.version, mySeat: live.mySeat, pub: live.pub, hand: live.hand, seats: live.seats } }));
  const [error, setError] = useState<string | null>(null);
  const state = live.pub!;
  const me = (live.mySeat ?? 0) as Player;
  useGameSounds('tavla', live.pub, me);
  const opp = (1 - me) as Player;
  const oppSeat = live.seats.find((s) => s.seat === opp);
  const names: [string, string] = me === 0 ? [t('tavla.you'), oppSeat?.name ?? '?'] : [oppSeat?.name ?? '?', t('tavla.you')];
  const bots: [boolean, boolean] = me === 0 ? [false, !!oppSeat?.is_bot] : [!!oppSeat?.is_bot, false];

  const send = async (action: unknown) => {
    setBusy(true);
    setError(null);
    try {
      await callGame('act', { roomId, action });
    } catch {
      setError(t('online.moveFailed'));
      live.refresh?.();
    } finally {
      setBusy(false);
    }
  };

  const autopilot = useAutopilot(live as any, roomId);
  const leave = async () => {
    if (state.phase !== 'matchOver') await callGame('leave', { roomId }).catch(() => {});
    onExit();
  };

  return (
    <>
      <TavlaBoard autopilot={autopilot}
        state={state}
        me={me}
        names={names}
        bots={bots}
        onRoll={() => send({ type: 'roll' })}
        onMove={(m: Move) => send({ type: 'move', move: m })}
        onExit={leave}
        leaveText={t('online.leaveText')}
        deadline={live.deadline}
        busy={busy}
      />
      {error && (
        <div className="net-error" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}
    </>
  );
}
