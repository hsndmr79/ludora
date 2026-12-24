// Cevrimici 101 Okey.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../../net/supabase';
import { useSpectating } from '../../online/spectating';
import type { RoomLive } from '../../net/rooms';
import { okey101ViewState, type Okey101Public } from '../../server/okey101Adapter';
import type { Tile } from '../okey/tiles';
import type { BotAction } from './bot';
import { Okey101Board } from './Okey101Board';
import { useGameSounds } from '../../ui/useGameSounds';
import { useBugSnapshot } from '../../debug/bugs';
import { useAutopilot } from '../../online/useAutopilot';

interface Props {
  live: RoomLive<Okey101Public, { hand: Tile[] }>;
  roomId: string;
  onExit: () => void;
}

export default function Okey101Online({ live, roomId, onExit }: Props) {
  const { t } = useTranslation();
  const watching = useSpectating();
  const [busy, setBusy] = useState(false);
  // 🐞 test donemi: hata bildiriminde o anki masa durumu
  useBugSnapshot(() => ({ game: 'okey101', mode: 'online', roomId, state: { version: live.version, mySeat: live.mySeat, pub: live.pub, hand: live.hand, seats: live.seats } }));
  const [error, setError] = useState<string | null>(null);
  const pub = live.pub!;
  const me = live.mySeat ?? 0;
  useGameSounds('okey101', live.pub, me);
  const state = useMemo(() => okey101ViewState(pub, me, live.hand?.hand ?? []), [pub, me, live.hand]);
  const names = useMemo(() => [0, 1, 2, 3].map((i) => (i === me && !watching ? t('okey.you') : (live.seats.find((s) => s.seat === i)?.name ?? '?'))), [live.seats, me, t, watching]);
  const bots = useMemo(() => [0, 1, 2, 3].map((i) => !!live.seats.find((s) => s.seat === i)?.is_bot), [live.seats]);

  const send = async (action: BotAction) => {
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
      <Okey101Board autopilot={autopilot} state={state} me={me} names={names} bots={bots} deadline={live.deadline} busy={busy} onAction={send} onExit={leave} leaveText={t('online.leaveText')} />
      {error && (
        <div className="net-error" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}
    </>
  );
}
