// Poker botu: elinin kazanma ihtimalini (equity) rastgele dagitimlarla tahmin eder, pot oranina gore
// gorur/artirir/pas gecer. Arada kucuk blof yapar; asiri agresif ya da asiri pasif degildir.
import { createDeck, type Card, type Rng } from '../cards';
import { bestHand } from './hand';
import { legalOf, pot, type PokerActionType, type PokerState } from './engine';

/** Elin kazanma payi (0..1): kalan kartlar rastgele tamamlanir, rakiplere rastgele el verilir. */
export function equity(hole: Card[], board: Card[], opponents: number, rng: Rng, iters = 160): number {
  if (opponents <= 0) return 1;
  const known = new Set([...hole, ...board].map((c) => c.id));
  const rest = createDeck().filter((c) => !known.has(c.id));
  let score = 0;
  for (let it = 0; it < iters; it++) {
    // Kismi karistirma: ihtiyac kadar kart cek
    const need = 5 - board.length + opponents * 2;
    const deck = rest.slice();
    for (let k = 0; k < need; k++) {
      const j = k + Math.floor(rng() * (deck.length - k));
      [deck[k], deck[j]] = [deck[j], deck[k]];
    }
    const full = [...board, ...deck.slice(0, 5 - board.length)];
    const mine = bestHand([...hole, ...full]).score;
    let ties = 0;
    let lost = false;
    for (let o = 0; o < opponents; o++) {
      const off = 5 - board.length + o * 2;
      const sc = bestHand([deck[off], deck[off + 1], ...full]).score;
      if (sc > mine) {
        lost = true;
        break;
      }
      if (sc === mine) ties++;
    }
    if (!lost) score += ties ? 1 / (ties + 1) : 1;
  }
  return score / iters;
}

export interface PokerMove {
  type: PokerActionType;
  amount?: number;
}

export function chooseAction(s: PokerState, seat: number, rng: Rng, level: 'easy' | 'normal' = 'normal'): PokerMove {
  const L = legalOf(s, seat);
  const opps = s.folded.filter((f, i) => i !== seat && !f && !s.out[i]).length;
  let e = equity(s.hole[seat], s.board, opps, rng, level === 'easy' ? 80 : 160);
  if (level === 'easy') e += (rng() - 0.5) * 0.25;
  const p = pot(s);
  const stack = s.stacks[seat];
  // Rakip sayisina gore "guclu el" esigi (cok rakip varken daha seçici)
  const strong = Math.min(0.85, 0.5 + 0.08 * (opps - 1));
  const good = Math.min(0.7, 0.32 + 0.07 * (opps - 1));
  const sizeTo = (frac: number) => {
    const to = Math.round(s.currentBet + Math.max(L.minTo - s.currentBet, (p + L.toCall) * frac));
    return Math.max(L.minTo, Math.min(L.maxTo, Math.round(to / s.sb) * s.sb || to));
  };
  const raise = (frac: number): PokerMove => {
    const to = sizeTo(frac);
    if (to >= L.maxTo || to - s.bets[seat] >= stack * 0.7) return { type: 'allin' };
    return { type: 'raise', amount: to };
  };
  const bluff = rng() < (level === 'easy' ? 0.03 : 0.05);

  if (L.toCall === 0) {
    if (L.canRaise && (e > strong || (e > good && rng() < 0.45) || bluff)) return raise(e > strong + 0.1 ? 0.75 : 0.5);
    return { type: 'check' };
  }
  const odds = L.toCall / (p + L.toCall);
  if (L.canRaise && (e > strong + 0.05 || (bluff && L.toCall <= s.bb * 3))) return raise(e > strong + 0.15 ? 0.9 : 0.6);
  // Ucuz gorme (kor kadar): ortalamanin belirgin ustundeki ellerle
  const fair = 1 / (opps + 1);
  if (e >= odds + 0.04 || (L.toCall <= s.bb && e > fair * 1.3)) {
    return L.toCall >= stack ? { type: 'allin' } : { type: 'call' };
  }
  return { type: 'fold' };
}
