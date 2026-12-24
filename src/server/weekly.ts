// Haftalik ozet: hangi hafta kapaniyor ve oyuncuya giden bilgiler.
import { weekKey } from './progress';

const DAY = 86400_000;

/** Biten son hafta (Pazartesi 00:00 UTC - Pazartesi 00:00 UTC). */
export function lastWeek(nowMs: number): { week: string; current: string; from: string; to: string } {
  const d = new Date(nowMs);
  const monday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - ((d.getUTCDay() + 6) % 7) * DAY;
  return { week: weekKey(monday - DAY), current: weekKey(nowMs), from: new Date(monday - 7 * DAY).toISOString(), to: new Date(monday).toISOString() };
}

/** Mesaj kutusundaki 'weekly' bildiriminin verisi. */
export interface WeeklyData {
  type: 'weekly';
  week: string;
  played: number;
  won: number;
  best: string;
  bestPlayed: number;
  bestWon: number;
  /** Genel siralama (butun oyunlardaki galibiyet); siralamada degilse null */
  rank: number | null;
  prevRank: number | null;
}
