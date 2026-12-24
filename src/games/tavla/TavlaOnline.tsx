// Cevrimici Tavla: zarlar ve hamleler sunucuda.
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../../net/supabase';
import { useSpectating } from '../../online/spectating';
import type { RoomLive } from '../../net/rooms';
import { move as applyMove, type Move, type Player, type TavlaState } from './engine';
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
  const watching = useSpectating();
  const [busy, setBusy] = useState(false);
  // 🐞 test donemi: hata bildiriminde o anki masa durumu
  useBugSnapshot(() => ({ game: 'tavla', mode: 'online', roomId, state: { version: live.version, mySeat: live.mySeat, pub: live.pub, hand: live.hand, seats: live.seats } }));
  const [error, setError] = useState<string | null>(null);
  // Yaptigim ama sunucunun henuz onaylamadigi hamleler: ekranda hemen oynanir (pul beklemeden gider)
  const [pending, setPending] = useState<Move[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  /** Bir hamle reddedilince sirada bekleyenler gonderilmez. */
  const gen = useRef(0);
  const server = live.pub!;
  const state = useMemo(() => {
    let st = server;
    try {
      for (const m of pending) st = applyMove(st, m);
      return st;
    } catch {
      return server;
    }
  }, [server, pending]);
  const me = (live.mySeat ?? 0) as Player;
  useGameSounds('tavla', live.pub, me);
  const opp = (1 - me) as Player;
  const oppSeat = live.seats.find((s) => s.seat === opp);
  const myName = watching ? (live.seats.find((s) => s.seat === me)?.name ?? '?') : t('tavla.you');
  const names: [string, string] = me === 0 ? [myName, oppSeat?.name ?? '?'] : [oppSeat?.name ?? '?', myName];
  const meBot = watching && !!live.seats.find((s) => s.seat === me)?.is_bot;
  const bots: [boolean, boolean] = me === 0 ? [meBot, !!oppSeat?.is_bot] : [!!oppSeat?.is_bot, meBot];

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
  /** Pul hamlesi: once ekranda, sonra sirayla sunucuya. */
  const sendMove = (m: Move) => {
    setError(null);
    setPending((p) => [...p, m]);
    const g = gen.current;
    queue.current = queue.current.then(async () => {
      if (g !== gen.current) return;
      try {
        await callGame('act', { roomId, action: { type: 'move', move: m } });
        setPending((p) => p.slice(1));
      } catch {
        // reddedildi: bekleyenleri at, masa sunucudaki haline donsun
        gen.current++;
        setPending([]);
        setError(t('online.moveFailed'));
        live.refresh?.();
      }
    });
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
        onMove={sendMove}
        onExit={leave}
        leaveText={t('online.leaveDuel')}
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
