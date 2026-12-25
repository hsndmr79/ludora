// Ilerleme: unvanlar (oyun basina, kalici), sezon puani, gunluk gorevler, basarimlar.
// Sayilar varsayilandir; yonetici panelinden degistirilebilir (app_config).

import { PAID_CHIPS } from './economy';

export type GameKey = 'pisti' | 'tavla' | 'okey' | 'okey101' | 'batak' | 'poker' | 'bilardo' | 'satranc' | 'rulet';
export const GAME_KEYS: GameKey[] = ['pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker', 'bilardo', 'satranc', 'rulet'];

export interface TitleDef {
  id: 'caylak' | 'cirak' | 'acemi' | 'kalfa' | 'usta' | 'buyukusta' | 'ustat' | 'efsane';
  wins: number;
  chips: number;
  items: string[];
}

export const TITLES: TitleDef[] = [
  { id: 'caylak', wins: 0, chips: 0, items: [] },
  { id: 'cirak', wins: 10, chips: 1_000, items: ['badge:cirak'] },
  { id: 'acemi', wins: 50, chips: 5_000, items: ['frame:bronze'] },
  { id: 'kalfa', wins: 150, chips: 15_000, items: ['frame:silver', 'treat:caketray'] },
  { id: 'usta', wins: 300, chips: 40_000, items: ['frame:gold', 'badge:usta'] },
  { id: 'buyukusta', wins: 500, chips: 80_000, items: ['frame:animated', 'tabletheme:master'] },
  { id: 'ustat', wins: 1_000, chips: 200_000, items: ['icon:crown', 'entrance:sparkle'] },
  { id: 'efsane', wins: 2_500, chips: 500_000, items: ['badge:efsane'] },
];

export function titleFor(wins: number, titles: TitleDef[] = TITLES): TitleDef {
  let cur = titles[0];
  for (const t of titles) if (wins >= t.wins) cur = t;
  return cur;
}
export function nextTitle(wins: number, titles: TitleDef[] = TITLES): TitleDef | null {
  return titles.find((t) => t.wins > wins) ?? null;
}
export const titleIndex = (id: string) => TITLES.findIndex((t) => t.id === id);

/** Yeni galibiyetle atlanan unvanlar (birden fazla da olabilir). */
export function titlesGained(before: number, after: number, titles: TitleDef[] = TITLES): TitleDef[] {
  return titles.filter((t) => t.wins > before && t.wins <= after && t.wins > 0);
}

/** Sezon puani: yuksek salonda kazanilan oyun daha cok puan verir. */
export const SEASON_WEIGHT: Record<string, number> = { acemi: 1, orta: 2, usta: 3, vip: 4 };
/** Sezon odulleri (cip) sira araligina gore. */
export const SEASON_PRIZES: { from: number; to: number; chips: number; badge: string }[] = [
  { from: 1, to: 1, chips: 100_000, badge: 'top1' },
  { from: 2, to: 3, chips: 50_000, badge: 'top3' },
  { from: 4, to: 10, chips: 25_000, badge: 'top10' },
  { from: 11, to: 100, chips: 5_000, badge: 'top100' },
];
export const seasonPrize = (rank: number) => SEASON_PRIZES.find((p) => rank >= p.from && rank <= p.to) ?? null;

/** Ayni rakiple 24 saatte bundan fazla galibiyet unvan/sezona sayilmaz (galibiyet sisirme onlemi). */
export const MAX_WINS_SAME_OPP_DAY = 5;

export const monthKey = (ms: number) => new Date(ms).toISOString().slice(0, 7);
export function weekKey(ms: number): string {
  const d = new Date(ms);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400_000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
/** Sezonun bitmesine kalan ms (her ayin 1'i 00:00 UTC). */
export function seasonEndsIn(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - ms;
}

// ---------------- Gunluk gorevler ----------------

export interface TaskDef {
  id: string;
  /** Hangi olay ilerletir. */
  on: 'play' | 'win' | 'pisti' | 'okeyFinish' | 'gift' | 'mars' | 'chat' | 'friend';
  game?: GameKey;
  goal: number;
  chips: number;
}
export const TASK_POOL: TaskDef[] = [
  { id: 'play3', on: 'play', goal: 3, chips: 300 },
  { id: 'play5', on: 'play', goal: 5, chips: 500 },
  { id: 'win1', on: 'win', goal: 1, chips: 400 },
  { id: 'win3', on: 'win', goal: 3, chips: 1000 },
  { id: 'pisti3', on: 'pisti', goal: 3, chips: 600 },
  { id: 'tavlaWin2', on: 'win', game: 'tavla', goal: 2, chips: 800 },
  { id: 'okeyWin1', on: 'win', game: 'okey', goal: 1, chips: 700 },
  { id: 'o101Play2', on: 'play', game: 'okey101', goal: 2, chips: 600 },
  { id: 'pistiWin1', on: 'win', game: 'pisti', goal: 1, chips: 500 },
  { id: 'batakPlay2', on: 'play', game: 'batak', goal: 2, chips: 600 },
  { id: 'pokerPlay2', on: 'play', game: 'poker', goal: 2, chips: 600 },
  { id: 'gift1', on: 'gift', goal: 1, chips: 500 },
  { id: 'okeyFinish1', on: 'okeyFinish', goal: 1, chips: 1000 },
  { id: 'friend1', on: 'friend', goal: 1, chips: 300 },
];
export const TASKS_ALL_BONUS_GEMS = 1;

export interface DailyTasks {
  date: string;
  ids: string[];
  progress: number[];
  claimed: boolean[];
  bonus: boolean;
}

/** O gunun gorevleri: tarih + kullanici kimligine gore belirlenimci (herkeste farkli, gun icinde sabit). exclude: su an yapilamayan gorevler. */
export function tasksFor(date: string, userId: string, vip: boolean, exclude: string[] = []): DailyTasks {
  let h = 2166136261;
  for (const ch of `${date}|${userId}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const pool = TASK_POOL.filter((d) => !exclude.includes(d.id));
  const ids: string[] = [];
  const n = vip && PAID_CHIPS ? 4 : 3; // gorevler cip verir
  while (ids.length < n && pool.length) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const i = h % pool.length;
    ids.push(pool.splice(i, 1)[0].id);
  }
  return { date, ids, progress: ids.map(() => 0), claimed: ids.map(() => false), bonus: false };
}

export interface ProgressEvent {
  on: TaskDef['on'];
  game?: GameKey;
  n?: number;
}

export function advanceTasks(t: DailyTasks, ev: ProgressEvent): DailyTasks {
  const progress = t.ids.map((id, i) => {
    const d = TASK_POOL.find((x) => x.id === id);
    if (!d || d.on !== ev.on || (d.game && d.game !== ev.game)) return t.progress[i];
    return Math.min(d.goal, t.progress[i] + (ev.n ?? 1));
  });
  return { ...t, progress };
}

// ---------------- Basarimlar ----------------

export interface AchievementDef {
  id: string;
  /** stats.ach sayaci ve hedefi */
  counter: string;
  goal: number;
  chips: number;
}
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'firstWin', counter: 'wins', goal: 1, chips: 500 },
  { id: 'firstOkey', counter: 'okeyFinish', goal: 1, chips: 1000 },
  { id: 'pisti10', counter: 'pisti', goal: 10, chips: 1500 },
  { id: 'mars5', counter: 'mars', goal: 5, chips: 1500 },
  { id: 'gifts100', counter: 'giftsSent', goal: 100, chips: 5000 },
  { id: 'countries7', counter: 'countries', goal: 7, chips: 3000 },
  { id: 'games100', counter: 'played', goal: 100, chips: 5000 },
  { id: 'friends10', counter: 'friends', goal: 10, chips: 2000 },
  { id: 'allGames', counter: 'gamesTried', goal: 4, chips: 1000 },
];

/** Yeni tamamlanan basarimlar. */
export function achievementsUnlocked(before: Record<string, number>, after: Record<string, number>, have: string[]): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) => !have.includes(`ach:${a.id}`) && (after[a.counter] ?? 0) >= a.goal && (before[a.counter] ?? 0) < a.goal + 1);
}

// ---------------- Lig (aylik sezon puanina gore) ----------------

export type LeagueId = 'bronze' | 'silver' | 'gold' | 'diamond' | 'master';
/** Ayin tum oyunlardaki sezon puani toplami bu esikleri gecince lig yukselir. Her ay basinda sifirlanir. */
export const LEAGUES: { id: LeagueId; min: number }[] = [
  { id: 'bronze', min: 0 },
  { id: 'silver', min: 20 },
  { id: 'gold', min: 60 },
  { id: 'diamond', min: 150 },
  { id: 'master', min: 400 },
];
export function leagueFor(points: number) {
  let i = 0;
  LEAGUES.forEach((l, k) => {
    if (points >= l.min) i = k;
  });
  return { id: LEAGUES[i].id, min: LEAGUES[i].min, next: LEAGUES[i + 1] ?? null };
}
