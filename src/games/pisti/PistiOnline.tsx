// Cevrimici Pisti: durum sunucudan gelir, hamleler sunucuya gider.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Card } from '../cards';
import { callGame } from '../../net/supabase';
import { useSpectating } from '../../online/spectating';
import type { RoomLive } from '../../net/rooms';
import type { PistiPublic } from '../../server/pistiAdapter';
import { PistiBoard } from './PistiBoard';
import { useGameSounds } from '../../ui/useGameSounds';
import { useBugSnapshot } from '../../debug/bugs';
import { useAutopilot } from '../../online/useAutopilot';

interface Props {
  live: RoomLive<PistiPublic, Card[]>;
  roomId: string;
  onExit: () => void;
}

export default function PistiOnline({ live, roomId, onExit }: Props) {
  const { t } = useTranslation();
  const watching = useSpectating();
  const [busy, setBusy] = useState(false);
  // 🐞 test donemi: hata bildiriminde o anki masa durumu
  useBugSnapshot(() => ({ game: 'pisti', mode: 'online', roomId, state: { version: live.version, mySeat: live.mySeat, pub: live.pub, hand: live.hand, seats: live.seats } }));
  const [error, setError] = useState<string | null>(null);
  const pub = live.pub!;
  const mySeat = live.mySeat ?? 0;
  useGameSounds('pisti', live.pub, mySeat);
  const n = pub.config.players;

  const names = useMemo(
    () => Array.from({ length: n }, (_, i) => (i === mySeat && !watching ? t('pisti.you') : (live.seats.find((s) => s.seat === i)?.name ?? '?'))),
    [live.seats, mySeat, n, t],
  );
  const bots = useMemo(() => Array.from({ length: n }, (_, i) => !!live.seats.find((s) => s.seat === i)?.is_bot), [live.seats, n]);

  const view = useMemo(() => ({ ...pub, myHand: live.hand ?? [] }), [pub, live.hand]);

  const play = async (cardId: string) => {
    setBusy(true);
    setError(null);
    try {
      await callGame('act', { roomId, action: { type: 'play', cardId } });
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
      <PistiBoard autopilot={autopilot} view={view} mySeat={mySeat} names={names} bots={bots} deadline={live.deadline} onPlay={play} onExit={leave} leaveText={t(live.room?.seats === 2 ? 'online.leaveDuel' : 'online.leaveText')} busy={busy} />
      {error && (
        <div className="net-error" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}
    </>
  );
}
