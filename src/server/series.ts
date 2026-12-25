// Iki kisilik seri: ayni iki oyuncu 3 ya da 5 maclik seri oynar, toplam skor tutulur.
// Seri, sonucu kesinlesince (3'te 2, 5'te 3) erken biter.

export const SERIES_LENGTHS = [3, 5] as const;
export type SeriesLength = (typeof SERIES_LENGTHS)[number];

export interface Series {
  of: SeriesLength;
  /** Ilk mac bitince belli olur; sonraki maclara baskasi oturamaz. */
  players: string[];
  /** Oyuncu kimligi -> kazandigi mac */
  score: Record<string, number>;
  played: number;
  over: boolean;
  /** Seri bitti ise kazanan; berabere: null */
  winner: string | null;
}

export const seriesLength = (raw: unknown): SeriesLength | null => SERIES_LENGTHS.find((n) => n === raw) ?? null;
export const newSeries = (of: SeriesLength): Series => ({ of, players: [], score: {}, played: 0, over: false, winner: null });

/** Biten maci seriye yazar. left: masadan kalkan oyuncu (seriyi de kaybeder). */
export function recordMatch(s: Series, players: string[], winner: string | null, left: string | null = null): Series {
  if (s.over) return s;
  const ids = s.players.length ? s.players : [...players].sort();
  const score = Object.fromEntries(ids.map((id) => [id, (s.score[id] ?? 0) + (id === winner ? 1 : 0)]));
  const played = s.played + 1;
  const [a, b] = ids;
  const lead = (score[a] ?? 0) - (score[b] ?? 0);
  // Rakip kalmadiysa (cipi yetmedi, masadan kalkti) seri surmez
  const over = !!left || ids.length < 2 || players.length < 2 || Math.abs(lead) > s.of - played || played >= s.of;
  const ahead = lead > 0 ? a : lead < 0 ? b : null;
  return { of: s.of, players: ids, score, played, over, winner: over ? (left ? (ids.find((id) => id !== left) ?? null) : (ahead ?? null)) : null };
}

/** Oynanacak (ya da oynanan) macin numarasi. */
export const matchNo = (s: Series) => Math.min(s.of, s.played + 1);
