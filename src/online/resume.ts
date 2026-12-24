// Yarim kalan masa: sayfa yenilenir ya da uygulama kapanip acilirsa oyuncu masasina geri doner.
import { ensureSession, supabase } from '../net/supabase';
import type { OnlineGameId } from '../screens/OnlineLobby';

export interface MyTable {
  roomId: string;
  game: OnlineGameId;
}

/** Oyun bu sureden uzun hareketsizse terk edilmis sayilir (sunucudaki tek masa kuraliyla ayni). */
const PLAYING_MS = 10 * 60_000;
const WAITING_MS = 2 * 60_000;

interface SeatRoom {
  rooms: { id: string; game: string; status: string; updated_at: string; config: { mode?: string } | null };
}

/** Hala oturdugum (ya da baglantim kopunca yerime botun gectigi) masa; yoksa null. */
export async function findMyTable(): Promise<MyTable | null> {
  if (!supabase) return null;
  try {
    const uid = await ensureSession();
    const { data } = await supabase
      .from('room_seats')
      .select('room_id, rooms!inner(id,game,status,updated_at,config)')
      .or(`user_id.eq.${uid},away_user.eq.${uid}`)
      .in('rooms.status', ['waiting', 'playing'])
      .limit(20);
    const rooms = ((data ?? []) as unknown as SeatRoom[])
      .map((x) => x.rooms)
      .filter((r) => Date.now() - new Date(r.updated_at).getTime() < (r.status === 'playing' ? PLAYING_MS : WAITING_MS))
      .sort((a, b) => (a.status === b.status ? b.updated_at.localeCompare(a.updated_at) : a.status === 'playing' ? -1 : 1));
    const r = rooms[0];
    return r ? { roomId: r.id, game: r.game === 'okey' && r.config?.mode === 'canak' ? 'canak' : (r.game as OnlineGameId) } : null;
  } catch {
    return null;
  }
}
