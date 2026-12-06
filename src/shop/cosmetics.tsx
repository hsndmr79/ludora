// Kusanilan kozmetikler: masa temasi, kart arkasi, tas deseni (belge kokune data-* olarak), avatar cercevesi.
// Etkinlik temasi (yonetici planlar) aktifse ve oyuncunun kendi masa temasi yoksa etkinlik temasi uygulanir.
import { useEffect, useState, type ReactNode } from 'react';
import { useProfile } from '../net/profile';
import { supabase } from '../net/supabase';

import { Emo } from '../ui/Emoji';
export interface AppEvent {
  id: number;
  name: Record<string, string>;
  theme: string;
  region: string[] | null;
  starts_at: string;
  ends_at: string;
}

let activeEvent: AppEvent | null = null;
export const currentEvent = () => activeEvent;

export function CosmeticsProvider({ children }: { children: ReactNode }) {
  const prof = useProfile();
  const eq = prof?.profile?.equipped ?? {};
  const inv = prof?.profile?.inventory ?? [];
  const [event, setEvent] = useState<AppEvent | null>(null);
  const owned = (id?: string | null) => !!id && inv.some((i) => i.id === id && (!i.until || i.until > Date.now()));

  useEffect(() => {
    if (!supabase) return;
    const now = new Date().toISOString();
    supabase
      .from('app_events')
      .select('*')
      .lte('starts_at', now)
      .gte('ends_at', now)
      .limit(5)
      .then(({ data }) => {
        const c = prof?.profile?.country;
        const ev = ((data ?? []) as AppEvent[]).find((e) => !e.region || (c && e.region.includes(c))) ?? null;
        activeEvent = ev;
        setEvent(ev);
      });
  }, [prof?.profile?.country]);

  useEffect(() => {
    const el = document.documentElement;
    const table = owned(eq.table) ? eq.table!.split(':')[1] : event ? `event-${event.theme}` : '';
    el.dataset.table = table;
    el.dataset.back = owned(eq.back) ? eq.back!.split(':')[1] : '';
    el.dataset.tile = owned(eq.tile) ? eq.tile!.split(':')[1] : '';
  }, [eq.table, eq.back, eq.tile, event, inv.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return <>{children}</>;
}

/** Avatar cercevesi (unvan/magaza/dogum gunu). */
export function Framed({ frame, crown, children }: { frame?: string | null; crown?: string | null; children: ReactNode }) {
  const f = frame?.split(':')[1];
  return (
    <span className={`framed ${f ? `framed--${f}` : ''}`}>
      {children}
      {crown && <span className="framed__crown" aria-hidden="true"><Emo e={crown === 'hat:party' ? '🥳' : crown === 'goldThrone' ? '🪑' : '👑'} /></span>}
    </span>
  );
}
