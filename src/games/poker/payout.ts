// El sonu gosterimi: potlar, kimsenin karsilamadigi (sahibine geri donen) fazla bahis cikarilarak.
// Motor bu fazlayi da potun icinde dagitir; ekranda "kazanilan pot" gibi gorunmemesi gerekir.
import type { PokerState, PotResult } from './engine';

export interface Payout {
  /** Gercekten kazanilan potlar (ana pot once). */
  pots: PotResult[];
  total: number;
}

export function payoutOf(s: Pick<PokerState, 'committed' | 'result'>): Payout {
  const pots = (s.result?.pots ?? []).map((p) => ({ ...p }));
  const sorted = s.committed.slice().sort((a, b) => b - a);
  const excess = (sorted[0] ?? 0) - (sorted[1] ?? 0);
  if (excess > 0 && pots.length) {
    const owner = s.committed.indexOf(sorted[0]);
    const last = pots[pots.length - 1];
    if (last.winners.length === 1 && last.winners[0] === owner) last.amount -= excess;
  }
  const paid = pots.filter((p) => p.amount > 0);
  return { pots: paid, total: paid.reduce((a, p) => a + p.amount, 0) };
}
