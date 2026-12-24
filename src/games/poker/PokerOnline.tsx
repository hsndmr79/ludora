// Cevrimici Poker: durum sunucudan gelir, hamleler sunucuya gider.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Card } from '../cards';
import { callGame } from '../../net/supabase';
import { useSpectating } from '../../online/spectating';
import type { RoomLive } from '../../net/rooms';
import { pokerViewState, type PokerPublic } from '../../server/pokerAdapter';
import { PokerBoard } from './PokerBoard';
import { useGameSounds } from '../../ui/useGameSounds';
import { useBugSnapshot } from '../../debug/bugs';
import { useAutopilot } from '../../online/useAutopilot';

interface Props {
  live: RoomLive<PokerPublic, Card[]>;
  roomId: string;
  onExit: () => void;
}

export default function PokerOnline({ live, roomId, onExit }: Props) {
  const { t } = useTranslation();
  const watching = useSpectating();
  const [busy, setBusy] = useState(false);
  useBugSnapshot(() => ({ game: 'poker', mode: 'online', roomId, state: { version: live.version, mySeat: live.mySeat, pub: live.pub, seats: live.seats } }));
  const [error, setError] = useState<string | null>(null);
  const pub = live.pub!;
  const me = live.mySeat ?? 0;
  useGameSounds('poker', live.pub, me);
  const state = useMemo(() => pokerViewState(pub, me, live.hand ?? []), [pub, me, live.hand]);
  const P = pub.config.players;
  const names = useMemo(() => Array.from({ length: P }, (_, i) => (i === me && !watching ? t('pisti.you') : (live.seats.find((s) => s.seat === i)?.name ?? '?'))), [live.seats, me, t, P, watching]);
  const bots = useMemo(() => Array.from({ length: P }, (_, i) => !!live.seats.find((s) => s.seat === i)?.is_bot), [live.seats, P]);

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
    if (pub.phase !== 'gameOver') await callGame('leave', { roomId }).catch(() => {});
    onExit();
  };

  return (
    <>
      <PokerBoard
        autopilot={autopilot}
        state={state}
        revealed={state.revealed}
        mySeat={me}
        names={names}
        bots={bots}
        deadline={live.deadline}
        busy={busy}
        onAction={(type, amount) => send({ type, amount })}
        onExit={leave}
        leaveText={t(live.room?.seats === 2 ? 'online.leaveDuel' : 'online.leaveText')}
      />
      {error && (
        <div className="net-error" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}
    </>
  );
}
