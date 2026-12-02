import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { callGame, onlineAvailable } from './supabase';
import type { Reward } from '../server/economy';

export interface Profile {
  id: string;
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
  inventory: { id: string; at: number }[];
  badges: { id: string; at: number }[];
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

  const refresh = useCallback(async () => {
    if (!onlineAvailable) return;
    try {
      const r = await callGame<{ profile: Profile; daily: DailyInfo }>('me', { tz: tz() });
      setProfile(r.profile);
      setDaily(r.daily);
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

  return <ProfileCtx.Provider value={{ profile, daily, loading, error, refresh, claim, save }}>{children}</ProfileCtx.Provider>;
}

export const useProfile = () => useContext(ProfileCtx);
