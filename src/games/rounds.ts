// Masa acilirken secilen oyun (el / maç) sayisi: tum oyunlarda ayni secenekler, bu sirayla.
export const ROUND_OPTIONS = [1, 3, 5, 9, 13] as const;
export type RoundCount = (typeof ROUND_OPTIONS)[number];
export const DEFAULT_ROUNDS: RoundCount = 5;

/** Gecersiz degerleri varsayilana ceker. */
export function pickRounds(n: unknown, fallback: RoundCount = DEFAULT_ROUNDS): RoundCount {
  const v = Number(n);
  return (ROUND_OPTIONS as readonly number[]).includes(v) ? (v as RoundCount) : fallback;
}
