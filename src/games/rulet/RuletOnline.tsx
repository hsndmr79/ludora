// Cevrimici Carpan Rulet: ayni masada herkes ayni carka bahis koyar; tur sonucu sunucudan gelir.
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../../net/supabase';
import type { RoomLive } from '../../net/rooms';
import type { RuletAction, RuletState } from '../../server/ruletAdapter';
import RuletGame from './RuletGame';

interface Props {
  live: RoomLive<RuletState, null>;
  roomId: string;
  onExit: () => void;
}

export default function RuletOnline({ live, roomId, onExit }: Props) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const pub = live.pub!;
  const me = live.mySeat ?? 0;
  const n = pub.points.length;
  const names = useMemo(() => Array.from({ length: n }, (_, i) => live.seats.find((s) => s.seat === i)?.name ?? '?'), [live.seats, n]);
  const bots = useMemo(() => Array.from({ length: n }, (_, i) => !!live.seats.find((s) => s.seat === i)?.is_bot), [live.seats, n]);

  const send = useCallback(
    async (action: RuletAction) => {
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

  const leave = async () => {
    if (pub.phase !== 'over') await callGame('leave', { roomId }).catch(() => {});
    onExit();
  };

  return (
    <>
      <RuletGame online={{ pub, me, names, bots, deadline: live.deadline, send }} onExit={leave} />
      {error && (
        <div className="net-error" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}
    </>
  );
}
