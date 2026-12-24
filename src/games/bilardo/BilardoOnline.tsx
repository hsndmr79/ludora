// Cevrimici Bilardo: durum sunucudan gelir, atislar sunucuya gider.
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../../net/supabase';
import { useSpectating } from '../../online/spectating';
import type { RoomLive } from '../../net/rooms';
import type { BilardoAction, BilardoServerState } from '../../server/bilardoAdapter';
import BilardoGame from './BilardoGame';

interface Props {
  live: RoomLive<BilardoServerState, null>;
  roomId: string;
  onExit: () => void;
}

export default function BilardoOnline({ live, roomId, onExit }: Props) {
  const { t } = useTranslation();
  const watching = useSpectating();
  const [error, setError] = useState<string | null>(null);
  const pub = live.pub!;
  const me = (live.mySeat ?? 0) as 0 | 1;
  const names = useMemo(() => [0, 1].map((i) => (i === me && !watching ? t('pisti.you') : (live.seats.find((s) => s.seat === i)?.name ?? '?'))) as [string, string], [live.seats, me, t, watching]);
  const bots = useMemo(() => [0, 1].map((i) => !!live.seats.find((s) => s.seat === i)?.is_bot) as [boolean, boolean], [live.seats]);

  const send = useCallback(
    async (action: BilardoAction) => {
      setError(null);
      try {
        await callGame('act', { roomId, action });
        return true;
      } catch {
        setError(t('online.moveFailed'));
        live.refresh?.();
        return false;
      }
    },
    [roomId, t, live],
  );

  const leave = async () => {
    if (pub.phase !== 'gameOver') await callGame('leave', { roomId }).catch(() => {});
    onExit();
  };

  return (
    <>
      <BilardoGame online={{ pub, me, names, bots, deadline: live.deadline, send }} onExit={leave} />
      {error && (
        <div className="net-error" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}
    </>
  );
}
