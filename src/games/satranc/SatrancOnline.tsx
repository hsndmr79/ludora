// Cevrimici Satranc: durum sunucudan gelir, hamleler sunucuya gider.
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../../net/supabase';
import type { RoomLive } from '../../net/rooms';
import type { SatrancAction, SatrancState } from '../../server/satrancAdapter';
import SatrancGame from './SatrancGame';

interface Props {
  live: RoomLive<SatrancState, null>;
  roomId: string;
  onExit: () => void;
}

export default function SatrancOnline({ live, roomId, onExit }: Props) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const pub = live.pub!;
  const me = (live.mySeat ?? 0) as 0 | 1;
  const names = useMemo(() => [0, 1].map((i) => live.seats.find((s) => s.seat === i)?.name ?? '?') as [string, string], [live.seats]);
  const bots = useMemo(() => [0, 1].map((i) => !!live.seats.find((s) => s.seat === i)?.is_bot) as [boolean, boolean], [live.seats]);

  const send = useCallback(
    async (action: SatrancAction) => {
      setError(null);
      try {
        // Ayni anda bir bot hamlesi kaydedildiyse sunucu "tekrar dene" der: bir kez daha gonder
        await callGame('act', { roomId, action }).catch(() => new Promise((r) => setTimeout(r, 700)).then(() => callGame('act', { roomId, action })));
        return true;
      } catch {
        setError(t('online.moveFailed'));
        live.refresh?.();
        return false;
      }
    },
    [roomId, t, live],
  );

  // Rakip masadan cikinca tahta yarim kalir ama oyun bitmistir
  const lost = live.room?.result?.forfeit;
  const forfeit = useMemo(() => (lost != null ? { won: lost !== me } : null), [lost, me]);

  const leave = async () => {
    if (!pub.result && !forfeit) await callGame('leave', { roomId }).catch(() => {});
    onExit();
  };

  return (
    <>
      <SatrancGame online={{ pub, me, names, bots, deadline: live.deadline, forfeit, send }} onExit={leave} />
      {error && (
        <div className="net-error" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}
    </>
  );
}
