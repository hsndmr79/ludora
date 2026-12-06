// Sosyal katman: arkadaslar/engellenenler, sayaçlar, oyuncu karti acma, sohbet, varlik (online) bildirimi.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { callGame, ensureSession, onlineAvailable, supabase } from './supabase';
import { useProfile } from './profile';

export interface PublicCard {
  id: string;
  name: string;
  avatar: string;
  photoUrl?: string | null;
  country?: string | null;
  level: number;
  vip?: boolean;
  verified?: boolean;
  fairPlay?: number;
  badges?: { id: string; at: number }[];
  stats?: Record<string, { played: number; won: number }>;
  chips?: number | null;
  online?: boolean;
  where?: string | null;
  birthday?: string | null;
  limited?: boolean;
  topGifts?: [string, number][];
  friend?: boolean;
  unread?: number;
  room?: { no: number | null; salon: string | null; status: string; game: string } | null;
  lastSeen?: string | null;
  titles?: Record<string, string>;
}

export interface ChatMsg {
  id: number;
  channel: string;
  user_id: string | null;
  name: string;
  body: string;
  lang?: string | null;
  created_at: string;
}

export interface InboxItem {
  id: number;
  kind: 'announcement' | 'support' | 'system' | 'gift' | 'birthday' | 'invite';
  title: string;
  body: string;
  data: any;
  created_at: string;
  read_at: string | null;
}

interface Ctx {
  userId: string | null;
  friends: Set<string>;
  blocked: Set<string>;
  counts: { inbox: number; dm: number; requests: number };
  refresh: () => Promise<void>;
  openCard: (userId: string, ctx?: { roomId?: string; context?: string }) => void;
  card: { userId: string; roomId?: string; context?: string } | null;
  closeCard: () => void;
  setWhere: (w: string | null) => void;
  /** Oyuncunun su an bulundugu yer (lobi / masa). */
  whereNow: () => string | null;
  toast: InboxItem | null;
  dismissToast: () => void;
}

const SocialCtx = createContext<Ctx | null>(null);

export function SocialProvider({ children }: { children: ReactNode }) {
  const prof = useProfile();
  const [userId, setUserId] = useState<string | null>(null);
  const [friends, setFriends] = useState<Set<string>>(new Set());
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [counts, setCounts] = useState({ inbox: 0, dm: 0, requests: 0 });
  const [card, setCard] = useState<Ctx['card']>(null);
  const [toast, setToast] = useState<InboxItem | null>(null);
  const where = useRef<string | null>('home');

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const uid = await ensureSession().catch(() => null);
    if (!uid) return;
    setUserId(uid);
    const [f, b, inbox, dm, req] = await Promise.all([
      supabase.from('friends').select('friend_id').eq('user_id', uid),
      supabase.from('blocks').select('blocked').eq('blocker', uid),
      supabase.from('inbox').select('id', { count: 'exact', head: true }).eq('user_id', uid).is('read_at', null),
      supabase.from('dm_messages').select('id', { count: 'exact', head: true }).eq('to_id', uid).is('read_at', null),
      supabase.from('friend_requests').select('from_id', { count: 'exact', head: true }).eq('to_id', uid),
    ]);
    setFriends(new Set((f.data ?? []).map((r: any) => r.friend_id)));
    setBlocked(new Set((b.data ?? []).map((r: any) => r.blocked)));
    setCounts({ inbox: inbox.count ?? 0, dm: dm.count ?? 0, requests: req.count ?? 0 });
  }, []);

  useEffect(() => {
    if (!onlineAvailable) return;
    refresh();
  }, [refresh, prof?.profile?.id]);

  // Varlik bildirimi: cevrimici gorunmek ve salon listesinde yer almak icin (60 sn'de bir)
  useEffect(() => {
    if (!onlineAvailable) return;
    const ping = () => callGame('presence', { where: where.current }).catch(() => {});
    const id = window.setInterval(ping, 60_000);
    return () => window.clearInterval(id);
  }, []);
  const setWhere = useCallback((w: string | null) => {
    if (where.current === w) return;
    where.current = w;
    if (onlineAvailable) callGame('presence', { where: w }).catch(() => {});
  }, []);

  // Canli bildirimler: yeni mesaj kutusu ogesi, ozel mesaj, arkadaslik istegi
  useEffect(() => {
    if (!supabase || !userId) return;
    const ch = supabase
      .channel(`me:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'inbox', filter: `user_id=eq.${userId}` }, (p) => {
        setCounts((c) => ({ ...c, inbox: c.inbox + 1 }));
        const it = p.new as InboxItem;
        setToast(it);
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'dm_messages', filter: `to_id=eq.${userId}` }, () => setCounts((c) => ({ ...c, dm: c.dm + 1 })))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests', filter: `to_id=eq.${userId}` }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friends', filter: `user_id=eq.${userId}` }, () => refresh())
      .subscribe();
    return () => {
      supabase?.removeChannel(ch);
    };
  }, [userId, refresh]);

  const value: Ctx = {
    userId,
    friends,
    blocked,
    counts,
    refresh,
    openCard: (id, c) => setCard({ userId: id, ...c }),
    card,
    closeCard: () => setCard(null),
    setWhere,
    whereNow: () => where.current,
    toast,
    dismissToast: () => setToast(null),
  };
  return <SocialCtx.Provider value={value}>{children}</SocialCtx.Provider>;
}

export const useSocial = () => useContext(SocialCtx);

/** Bir kanalin sohbeti (son 60 mesaj + canli). Engellenenlerin mesajlari gizlenir. */
export function useChat(channel: string | null) {
  const social = useSocial();
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  useEffect(() => {
    if (!supabase || !channel) return;
    let alive = true;
    supabase
      .from('chat_messages')
      .select('*')
      .eq('channel', channel)
      .order('created_at', { ascending: false })
      .limit(60)
      .then(({ data }) => alive && setMsgs(((data ?? []) as ChatMsg[]).reverse()));
    const ch = supabase
      .channel(`chat:${channel}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `channel=eq.${channel}` }, (p) => {
        setMsgs((m) => (m.some((x) => x.id === (p.new as ChatMsg).id) ? m : [...m.slice(-99), p.new as ChatMsg]));
      })
      .subscribe();
    return () => {
      alive = false;
      supabase?.removeChannel(ch);
    };
  }, [channel]);
  const visible = msgs.filter((m) => !m.user_id || !social?.blocked.has(m.user_id));
  const send = async (text: string) => {
    if (!channel) return null;
    try {
      await callGame('chatSend', { channel, text });
      return null;
    } catch (e: any) {
      return String(e?.message ?? 'error');
    }
  };
  return { msgs: visible, send };
}
