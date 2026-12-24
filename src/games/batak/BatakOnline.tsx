// Cevrimici Batak: durum sunucudan gelir, hamleler sunucuya gider.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Card } from '../cards';
import { callGame } from '../../net/supabase';
import { useSpectating } from '../../online/spectating';
import type { RoomLive } from '../../net/rooms';
import { batakViewState, type BatakPublic } from '../../server/batakAdapter';
import { BatakBoard } from './BatakBoard';
import { useGameSounds } from '../../ui/useGameSounds';
import { useBugSnapshot } from '../../debug/bugs';
import { useAutopilot } from '../../online/useAutopilot';

interface Props {
  live: RoomLive<BatakPublic, Card[]>;
  roomId: string;
  onExit: () => void;
}

export default function BatakOnline({ live, roomId, onExit }: Props) {
  const { t } = useTranslation();
  const watching = useSpectating();
  const [busy, setBusy] = useState(false);
  useBugSnapshot(() => ({ game: 'batak', mode: 'online', roomId, state: { version: live.version, mySeat: live.mySeat, pub: live.pub, hand: live.hand, seats: live.seats } }));
  const [error, setError] = useState<string | null>(null);
  const pub = live.pub!;
  const me = live.mySeat ?? 0;
  useGameSounds('batak', live.pub, me);
  const state = useMemo(() => batakViewState(pub, me, live.hand ?? []), [pub, me, live.hand]);
  const names = useMemo(() => [0, 1, 2, 3].map((i) => (i === me && !watching ? t('pisti.you') : (live.seats.find((s) => s.seat === i)?.name ?? '?'))), [live.seats, me, t, watching]);
  const bots = useMemo(() => [0, 1, 2, 3].map((i) => !!live.seats.find((s) => s.seat === i)?.is_bot), [live.seats]);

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
      <BatakBoard
        autopilot={autopilot}
        state={state}
        mySeat={me}
        names={names}
        bots={bots}
        deadline={live.deadline}
        busy={busy}
        onBid={(bid) => send({ type: 'bid', bid })}
        onTrump={(suit) => send({ type: 'trump', suit })}
        onPlay={(cardId) => send({ type: 'play', cardId })}
        onExit={leave}
        leaveText={t('online.leaveText')}
      />
      {error && (
        <div className="net-error" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}
    </>
  );
}
