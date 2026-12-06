import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { callGame, onlineAvailable } from './supabase';
import type { Reward } from '../server/economy';

export interface Profile {
  id: string;
  realName?: string | null;
  photoUrl?: string | null;
  countrySetAt?: string | null;
  privacy: { friendReq: 'all' | 'fof' | 'none'; hideOnline: boolean; hideChips: boolean; handWatch: boolean; nickOnly: boolean; birthdayBanner: boolean; invites?: 'all' | 'friends' | 'none' };
  settings: Record<string, boolean>;
  fairPlay: number;
  verified: boolean;
  piUsername: string | null;
  birthday: string | null;
  inviteCode: string | null;
  invitedBy: string | null;
  lang: string | null;
  role: 'user' | 'admin';
  termsAt: string | null;
  mutedUntil: string | null;
  deleteRequestedAt: string | null;
  stats: Record<string, any>;
  equipped?: Record<string, string | null>;
  nickname: string | null;
  name: string;
  avatar: string;
  country: string | null;
  showFlag: boolean;
  chips: number;
  gems: number;
  xp: number;
  level: { level: number; into: number; need: number };
  vip: boolean;
  vipUntil: string | null;
  inventory: { id: string; at: number; until?: number }[];
  badges: { id: string; at: number; name?: string; rank?: number }[];
}

export interface Flags {
  piLogin: boolean;
  piPayments: boolean;
  ads: boolean;
  push: boolean;
  translate: boolean;
  guestLogin: boolean;
  /** Test donemi: 🐞 hata bildirme dugmesi gorunur */
  testMode?: boolean;
  /** Ana sayfa bolumleri (yonetim panelinden acilir/kapanir) */
  fortune?: boolean;
  dailyCup?: boolean;
  seasonPass?: boolean;
  league?: boolean;
  /** Oyunlar (false = gizli; Pi incelemesi icin kapatilabilir) */
  gamePoker?: boolean;
  gameRulet?: boolean;
}

export interface DailyInfo {
  canClaim: boolean;
  day: number;
  progress: number;
  month: string;
}

interface Ctx {
  profile: Profile | null;
  daily: DailyInfo | null;
  flags: Flags | null;
  blocked: 'age' | 'suspended' | null;
  birthdayGift: { chips: number; gems: number } | null;
  setProfile: (p: Profile) => void;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  claim: () => Promise<{ reward: Reward; bonus: number; day: number } | null>;
  save: (patch: { nickname?: string; avatar?: string; country?: string; showFlag?: boolean }) => Promise<string | null>;
}

const ProfileCtx = createContext<Ctx | null>(null);
const tz = () => new Date().getTimezoneOffset();

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [daily, setDaily] = useState<DailyInfo | null>(null);
  const [loading, setLoading] = useState(onlineAvailable);
  const [error, setError] = useState<string | null>(null);
  const [flags, setFlags] = useState<Flags | null>(null);
  const [blocked, setBlocked] = useState<Ctx['blocked']>(null);
  const [birthdayGift, setBirthdayGift] = useState<Ctx['birthdayGift']>(null);

  const refresh = useCallback(async () => {
    if (!onlineAvailable) return;
    try {
      const r = await callGame<{ profile: Profile; daily: DailyInfo; flags: Flags; blocked: Ctx['blocked']; birthday: Ctx['birthdayGift'] }>('me', { tz: tz() });
      setProfile(r.profile);
      setDaily(r.daily);
      setFlags(r.flags ?? null);
      setBlocked(r.blocked ?? null);
      if (r.birthday) setBirthdayGift(r.birthday);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const claim = useCallback(async () => {
    try {
      const r = await callGame<{ reward: Reward; bonus: number; day: number; profile: Profile }>('claimDaily', { tz: tz() });
      setProfile(r.profile);
      setDaily((d) => (d ? { ...d, canClaim: false, progress: r.day, day: r.day } : d));
      return r;
    } catch {
      await refresh();
      return null;
    }
  }, [refresh]);

  const save = useCallback(async (patch: { nickname?: string; avatar?: string; country?: string; showFlag?: boolean }) => {
    try {
      const r = await callGame<{ profile: Profile }>('setProfile', patch);
      setProfile(r.profile);
      return null;
    } catch (e: any) {
      return String(e?.message ?? 'error');
    }
  }, []);

  return <ProfileCtx.Provider value={{ profile, daily, flags, blocked, birthdayGift, setProfile, loading, error, refresh, claim, save }}>{children}</ProfileCtx.Provider>;
}

export const useProfile = () => useContext(ProfileCtx);
