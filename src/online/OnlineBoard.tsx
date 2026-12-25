// Oyunun cevrimici masasi: canli oyun, izleme ve mac tekrari ayni masayi kullanir.
import { lazy } from 'react';
import type { RoomLive } from '../net/rooms';

const BOARDS = {
  pisti: lazy(() => import('../games/pisti/PistiOnline')),
  tavla: lazy(() => import('../games/tavla/TavlaOnline')),
  okey: lazy(() => import('../games/okey/OkeyOnline')),
  okey101: lazy(() => import('../games/okey101/Okey101Online')),
  batak: lazy(() => import('../games/batak/BatakOnline')),
  poker: lazy(() => import('../games/poker/PokerOnline')),
  bilardo: lazy(() => import('../games/bilardo/BilardoOnline')),
  satranc: lazy(() => import('../games/satranc/SatrancOnline')),
  rulet: lazy(() => import('../games/rulet/RuletOnline')),
};
export type BoardGame = keyof typeof BOARDS;

export function OnlineBoard({ game, live, roomId, onExit }: { game: BoardGame; live: RoomLive; roomId: string; onExit: () => void }) {
  const Board = BOARDS[game];
  return <Board live={live} roomId={roomId} onExit={onExit} />;
}
