import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomHighlights } from '../server/highlight';
import type { Series } from '../server/series';
import { actListeners, callGame, ensureSession, supabase, type ActResult } from './supabase';

export interface RoomRow {
  id: string;
  game: string;
  config: any;
  seats: number;
  status: 'waiting' | 'playing' | 'finished';
  table_no?: number | null;
  host: string;
  is_private: boolean;
  bots_at: string;
  created_at: string;
  updated_at?: string;
  salon?: string;
  stake?: number;
  spectators?: boolean;
  /** Masa doldu: bu ana kadar "Baslat" onayi beklenir. */
  ready_at?: string | null;
  ready_seats?: number[];
  tournament_id?: string | null;
  /** Iki kisilik seri: toplam skor. */
  series?: Series | null;
  /** Oyun sonu ozeti: koltuk basina en iyi hamle ve oyun puani. */
  highlights?: RoomHighlights | null;
  /** Oyun bitti: "Devam Et" diyenlerin gectigi ayni numarali masa. */
  next_room?: string | null;
  /** Masa sahibine: daveti reddedenler. */
  declines?: { name: string; at: number }[];
  result?: { winners: number[]; stake: number; pot: number; rake: number; prize: number; forfeit?: number | null; draw?: boolean; elo?: Record<string, { r: number; d: number }> | null } | null;
}
export interface SeatRow {
  room_id: string;
  seat: number;
  user_id: string | null;
  name: string | null;
  is_bot: boolean;
  /** Oyuncu oyunu bota devretti (koltuk onda kalir). */
  auto?: boolean;
  /** Baglantisi koptu: yerine bot oynuyor (oyuncu geri donunce koltuguna oturur). */
  away_user?: string | null;
  away_name?: string | null;
}
export interface RoomWithSeats extends RoomRow {
  room_seats: SeatRow[];
}

/** Salondaki masalar: bekleyenler ve oynananlar - canli guncellenir. */
export function useRoomList(game: string) {
  const [rooms, setRooms] = useState<RoomWithSeats[]>([]);
  const [loading, setLoading] = useState(true);
  const timer = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    await ensureSession();
    const { data } = await supabase
      .from('rooms')
      .select('*, room_seats(*)')
      .eq('game', game)
      .in('status', ['waiting', 'playing'])
      .is('tournament_id', null)
      .order('created_at', { ascending: false })
      .limit(60);
    setRooms((data as RoomWithSeats[]) ?? []);
    setLoading(false);
  }, [game]);

  useEffect(() => {
    if (!supabase) return;
    load();
    const refetch = () => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(load, 250);
    };
    const ch = supabase
      .channel(`lobby-${game}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, refetch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_seats' }, refetch)
      .subscribe();
    const poll = window.setInterval(load, 15000);
    return () => {
      supabase!.removeChannel(ch);
      window.clearInterval(poll);
    };
  }, [game, load]);

  return { rooms, loading, reload: load };
}

export interface RoomLive<P = any, Hd = any> {
  room: RoomRow | null;
  seats: SeatRow[];
  pub: P | null;
  version: number;
  deadline: number | null;
  hand: Hd | null;
  mySeat: number | null;
  userId: string | null;
  gone: boolean;
  /** Izleyici olarak izin verilmis oyuncunun eli (el izleme). */
  watchHand?: Hd | null;
  refresh?: () => void;
}

/** Tek bir masanin canli durumu: masa, koltuklar, acik durum ve SADECE kendi elin. */
export function useRoom<P = any, Hd = any>(roomId: string): RoomLive<P, Hd> & { refresh: () => void; ping?: number | null } {
  const [live, setLive] = useState<RoomLive<P, Hd>>({ room: null, seats: [], pub: null, version: -1, deadline: null, hand: null, mySeat: null, userId: null, gone: false });
  const timer = useRef<number | null>(null);
  const lastBeat = useRef(0);
  /** Sunucuya gidip gelme suresi (ms); -1 = baglanti yok. Masadaki sinyal cubugu icin. */
  const [ping, setPing] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    const uid = await ensureSession();
    const [{ data: room }, { data: seats }, { data: st }, { data: hand }, { data: wh }] = await Promise.all([
      supabase.from('rooms').select('*').eq('id', roomId).maybeSingle(),
      supabase.from('room_seats').select('*').eq('room_id', roomId).order('seat'),
      supabase.from('room_state').select('*').eq('room_id', roomId).maybeSingle(),
      supabase.from('room_hands').select('*').eq('room_id', roomId).eq('user_id', uid).maybeSingle(),
      supabase.from('watch_hands').select('hand').eq('room_id', roomId).eq('watcher', uid).maybeSingle(),
    ]);
    const seatRows = (seats as SeatRow[]) ?? [];
    setLive((prev) => {
      const version = st?.version ?? -1;
      // Eski bir surum gec gelirse yok say
      if (version < prev.version && prev.room) return prev;
      return {
        room: (room as RoomRow) ?? null,
        seats: seatRows,
        pub: (st?.public as P) ?? null,
        version,
        deadline: st?.turn_deadline ? new Date(st.turn_deadline).getTime() : null,
        hand: (hand?.hand as Hd) ?? null,
        mySeat: seatRows.find((s) => s.user_id === uid)?.seat ?? seatRows.find((s) => s.away_user === uid)?.seat ?? null,
        userId: uid,
        gone: !room,
        watchHand: (wh?.hand as Hd) ?? null,
      };
    });
  }, [roomId]);

  // Kendi hamlemin yaniti: yeni durum hemen ekrana (canli bildirim ve yeniden okuma beklenmez)
  useEffect(() => {
    const on = (r: ActResult) => {
      if (r.room !== roomId) return;
      setLive((prev) => {
        if (!prev.room || r.version <= prev.version) return prev;
        return { ...prev, pub: r.pub as P, version: r.version, deadline: r.deadline ? new Date(r.deadline).getTime() : null, hand: (r.hand as Hd) ?? prev.hand };
      });
    };
    actListeners.add(on);
    return () => {
      actListeners.delete(on);
    };
  }, [roomId]);

  useEffect(() => {
    if (!supabase) return;
    load();
    const refetch = () => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(load, 60);
    };
    const f = `room_id=eq.${roomId}`;
    const ch = supabase
      .channel(`room-${roomId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_state', filter: f }, refetch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_seats', filter: f }, refetch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_hands', filter: f }, refetch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, refetch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'watch_hands', filter: f }, refetch)
      .subscribe();
    // Yedek: baglanti koparsa diye seyrek yenileme
    const poll = window.setInterval(load, 6000);
    return () => {
      supabase!.removeChannel(ch);
      window.clearInterval(poll);
    };
  }, [roomId, load]);

  // Zamanlayici: bekleme suresi / hamle suresi dolunca sunucuyu durt
  useEffect(() => {
    const id = window.setInterval(() => {
      const r = live.room;
      if (!r) return;
      const now = Date.now();
      const away = r.status === 'playing' && live.seats.some((s) => s.away_user === live.userId);
      const due =
        (r.status === 'waiting' && (r.ready_at ? new Date(r.ready_at).getTime() <= now : new Date(r.bots_at).getTime() <= now)) ||
        (r.status === 'playing' && live.deadline !== null && live.deadline <= now) ||
        (away && now - lastBeat.current > 3000);
      // Oturan oyuncu 8 sn'de bir "buradayim" der (45 sn sessiz kalanin yerine bot gecer; geri gelince koltuguna doner)
      const beat = live.mySeat !== null && r.status !== 'finished' && now - lastBeat.current > 8_000;
      if (due || beat) {
        lastBeat.current = now;
        const t0 = performance.now();
        callGame('tick', { roomId })
          .then(() => setPing(Math.round(performance.now() - t0)))
          .catch(() => {
            setPing(-1);
            // sinyal gidemedi: 8 sn beklemeden bir sonraki turda tekrar dene (koltuk bota gecmesin)
            lastBeat.current = 0;
          });
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [live.room, live.deadline, live.mySeat, live.seats, live.userId, roomId]);

  return { ...live, refresh: load, ping };
}
