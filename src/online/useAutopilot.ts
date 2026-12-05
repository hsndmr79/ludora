// Cevrimici masada "Oyun botu": oyuncu oyunu bota devreder / geri alir (sunucu 'autopilot' islemi).
import { useEffect, useState } from 'react';
import { callGame } from '../net/supabase';
import type { RoomLive } from '../net/rooms';
import type { AutoPilotProps } from '../ui/AutoPilot';

export function useAutopilot(live: RoomLive, roomId: string): AutoPilotProps | undefined {
  const seat = live.seats.find((s) => s.user_id === live.userId && !s.is_bot);
  const server = !!seat?.auto;
  const [on, setOn] = useState(server);
  const [busy, setBusy] = useState(false);
  useEffect(() => setOn(server), [server]);
  if (!seat || live.room?.status !== 'playing') return undefined;
  return {
    on,
    busy,
    onChange: (v) => {
      setOn(v);
      setBusy(true);
      callGame('autopilot', { roomId, on: v })
        .catch(() => setOn(!v))
        .finally(() => setBusy(false));
    },
  };
}
