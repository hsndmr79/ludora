// Satranc yapay zekasi: alfa-beta (negamax) + yalnizca-alma aramasi (quiescence) + MVV-LVA siralama,
// tas-kare tablolariyla degerlendirme. Ayni pozisyon uzerinde make/unmake ile calisir (hizli).
// Seviyeler: kolay (sig + rastgelelik), orta (3 kat), zor (zaman sinirli derinlestirme, 6 kata kadar).
import { B, K, N, P, Position, Q, R, uciOf, type Move } from './engine';

export type Level = 'easy' | 'normal' | 'hard';

const VAL = [0, 100, 320, 330, 500, 900, 0];
// Tas-kare tablolari beyaz icin, a8..h8 ilk satir (okunur bicimde); beyaz kare s icin indeks (7-r)*8+f.
const PST: Record<number, number[]> = {
  [P]: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [N]: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [B]: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [R]: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [Q]: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [K]: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};
const KING_END = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];

/** Sirasi gelen tarafin gozunden puan (santipiyon). */
export function evaluate(pos: Position): number {
  const b = pos.board;
  let score = 0;
  let nonPawn = 0;
  for (let s = 0; s < 64; s++) {
    const t = Math.abs(b[s]!);
    if (t && t !== P && t !== K) nonPawn += VAL[t]!;
  }
  const endgame = nonPawn <= 1300;
  for (let s = 0; s < 64; s++) {
    const v = b[s]!;
    if (!v) continue;
    const t = Math.abs(v);
    const r = s >> 3, f = s & 7;
    const idx = v > 0 ? (7 - r) * 8 + f : r * 8 + f;
    const table = t === K && endgame ? KING_END : PST[t]!;
    const sc = VAL[t]! + table[idx]!;
    score += v > 0 ? sc : -sc;
  }
  return score * pos.turn;
}

const MATE = 100_000;
const mvvLva = (m: Move) => (m.captured ? VAL[Math.abs(m.captured)]! * 10 - VAL[Math.abs(m.piece)]! / 10 : 0) + (m.promo ? VAL[m.promo]! : 0);

class Timeout extends Error {}

class Searcher {
  nodes = 0;
  constructor(
    private pos: Position,
    private deadline: number,
  ) {}

  private tick() {
    if ((++this.nodes & 1023) === 0 && performance.now() > this.deadline) throw new Timeout();
  }

  private legalOrdered(captures: boolean, first?: string): Move[] {
    const us = this.pos.turn;
    const ms = this.pos.pseudo(captures).filter((m) => {
      this.pos.make(m);
      const ok = !this.pos.inCheck(us);
      this.pos.unmake();
      return ok;
    });
    ms.sort((a, b) => mvvLva(b) - mvvLva(a));
    if (first) {
      const i = ms.findIndex((m) => uciOf(m) === first);
      if (i > 0) ms.unshift(ms.splice(i, 1)[0]!);
    }
    return ms;
  }

  quiesce(alpha: number, beta: number, depth = 0): number {
    this.tick();
    const stand = evaluate(this.pos);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (depth > 6) return alpha;
    for (const m of this.legalOrdered(true)) {
      this.pos.make(m);
      const sc = -this.quiesce(-beta, -alpha, depth + 1);
      this.pos.unmake();
      if (sc >= beta) return beta;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  negamax(depth: number, alpha: number, beta: number, ply: number): number {
    this.tick();
    if (this.pos.half >= 100) return 0;
    if (depth <= 0) return this.quiesce(alpha, beta);
    const ms = this.legalOrdered(false);
    if (!ms.length) return this.pos.inCheck() ? -MATE + ply : 0;
    for (const m of ms) {
      this.pos.make(m);
      const sc = -this.negamax(depth - 1, -beta, -alpha, ply + 1);
      this.pos.unmake();
      if (sc >= beta) return beta;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  /** Kokte tum hamlelerin puani (rastgelelik ve en iyi secimi icin). */
  /** full: tum hamlelerin tam puani; degilse en iyiden 20+ kotu olanlar sadece "kotu" diye isaretlenir (hizli). */
  root(depth: number, first?: string, full = false): { move: Move; score: number }[] {
    const out: { move: Move; score: number }[] = [];
    let alpha = -MATE * 2;
    for (const m of this.legalOrdered(false, first)) {
      this.pos.make(m);
      const sc = -this.negamax(depth - 1, -MATE * 2, full ? MATE * 2 : -(alpha - 20), 1);
      this.pos.unmake();
      out.push({ move: m, score: sc });
      if (sc > alpha) alpha = sc;
    }
    return out.sort((a, b) => b.score - a.score);
  }
}

export interface Think {
  uci: string;
  depth: number;
  score: number;
}

/** En iyi hamleyi bulur. rng sadece kolay seviyedeki rastgelelik icin. */
export function bestMove(fen: string, level: Level, rng: () => number = Math.random, opts: { maxMs?: number } = {}): Think | null {
  const cap = (ms: number) => performance.now() + Math.min(ms, opts.maxMs ?? Infinity);
  const pos = Position.fromFEN(fen);
  const legal = pos.moves();
  if (!legal.length) return null;
  if (legal.length === 1) return { uci: uciOf(legal[0]!), depth: 0, score: 0 };

  if (level === 'easy') {
    // 2 kat ara, puana gurultu ekle; bazen ilk akla geleni oyna
    let raw: { move: Move; score: number }[];
    try {
      raw = new Searcher(pos, cap(5000)).root(2, undefined, true);
    } catch (e) {
      if (!(e instanceof Timeout)) throw e;
      raw = new Searcher(pos, performance.now() + 60_000).root(1, undefined, true);
    }
    const scored = raw.map((x) => ({ ...x, score: x.score + (rng() - 0.5) * 240 }));
    scored.sort((a, b) => b.score - a.score);
    const pick = rng() < 0.2 ? scored[Math.floor(rng() * Math.min(4, scored.length))]! : scored[0]!;
    return { uci: uciOf(pick.move), depth: 2, score: Math.round(pick.score) };
  }

  const budget = Math.min(level === 'normal' ? 700 : 2200, opts.maxMs ?? Infinity);
  const maxDepth = level === 'normal' ? 3 : 6;
  const deadline = performance.now() + budget;
  let best: Think | null = null;
  for (let d = 1; d <= maxDepth; d++) {
    const s = new Searcher(pos, level === 'normal' && d <= 3 && opts.maxMs === undefined ? performance.now() + 15000 : d === 1 ? performance.now() + 60_000 : deadline);
    try {
      const res = s.root(d, best?.uci);
      const top = res[0]!;
      // ayni puanli hamleler arasinda kucuk cesitlilik (her oyun ayni olmasin)
      const ties = res.filter((x) => x.score >= top.score - (level === 'normal' ? 15 : 5));
      const pick = ties[Math.floor(rng() * ties.length)]!;
      best = { uci: uciOf(pick.move), depth: d, score: pick.score };
      if (Math.abs(top.score) > MATE - 100) break; // mat bulundu
    } catch (e) {
      if (!(e instanceof Timeout)) throw e;
      break;
    }
    if (performance.now() > deadline) break;
  }
  return best ?? { uci: uciOf(legal[0]!), depth: 0, score: 0 };
}
