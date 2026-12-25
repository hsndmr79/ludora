// Oyun sonu ozeti: her hamleden sonra "guzel hamle" adaylarini bulur; oyuncu basina en iyisi saklanir.
// Saf fonksiyonlar: sunucuda (saveState) calisir, testleri tarayicisiz kosar.
import { sideOf as pistiSide } from '../games/pisti/engine';
import { groupOf } from '../games/bilardo/rules';
import type { GameId } from './adapter';

export type HighlightKey =
  | 'pisti' | 'bigTake'
  | 'mars' | 'hits' | 'double'
  | 'okeyFinish' | 'pairsFinish' | 'pairsOkeyFinish' | 'handWin' | 'elden' | 'opened'
  | 'bidMade' | 'tricks'
  | 'pot'
  | 'eightWin' | 'balls'
  | 'mate' | 'promote' | 'capture'
  | 'wheelWin';

export interface Highlight {
  key: HighlightKey;
  /** Yazidaki sayi (puan, tas, kart...). */
  n?: number;
  /** Poker eli (poker.hand.*) ya da satranc tasi (q r b n). */
  x?: string;
  /** Karsilastirma degeri: buyuk olan saklanir. */
  score: number;
}

export interface RoomHighlights {
  /** koltuk -> en iyi hamle */
  best: Record<string, Highlight>;
  /** koltuk -> oyun ici puan (oyun bitince yazilir; satrancta yok) */
  points?: Record<string, number>;
}

type Found = Highlight & { seat: number };

/** Okey/101 bitisleri: zor olan daha degerli. */
const FINISH: Partial<Record<HighlightKey, number>> = { pairsOkeyFinish: 40, okeyFinish: 30, elden: 25, pairsFinish: 20 };
const PIECE: Record<string, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
/** FEN'deki taslarin sayisi: buyuk harf beyaz, kucuk harf siyah. */
function pieces(fen: string) {
  const c: Record<string, number> = {};
  for (const ch of fen.split(' ')[0]) if (/[a-z]/i.test(ch)) c[ch] = (c[ch] ?? 0) + 1;
  return c;
}

/** Bu hamleyle olusan ozet adaylari. */
export function findHighlights(game: GameId, prev: any, next: any): Found[] {
  if (!prev || !next) return [];
  const out: Found[] = [];
  const handEnded = (s: any) => s.phase === 'handOver' || s.phase === 'gameOver';
  const justEnded = !handEnded(prev) && handEnded(next);
  switch (game) {
    case 'pisti': {
      const e = next.lastEvent;
      if (!e || e === prev.lastEvent || e.type !== 'capture') break;
      const taken = e.taken?.length ?? 0;
      if (e.pisti) out.push({ seat: e.seat, key: 'pisti', n: e.pisti, score: 100 + e.pisti });
      else if (taken >= 4) out.push({ seat: e.seat, key: 'bigTake', n: taken, score: taken });
      break;
    }
    case 'tavla': {
      const r = next.lastResult;
      if (r && r !== prev.lastResult && r.mars) out.push({ seat: r.winner, key: 'mars', score: 100 });
      // Kirilan pul rakibin barina gider; tur bitince hamle listesi sifirlandigi icin bar'a bakilir
      const p = prev.turn as 0 | 1;
      if (prev.phase === 'moving' && next.bar[1 - p] > prev.bar[1 - p]) {
        const hits = prev.movesThisTurn.filter((m: any) => m.hit).length + 1;
        out.push({ seat: p, key: 'hits', n: hits, score: 10 * hits });
      }
      if (prev.phase === 'rolling' && next.rollNo !== prev.rollNo && next.rolled?.[0] === next.rolled?.[1]) out.push({ seat: p, key: 'double', n: next.rolled[0], score: next.rolled[0] });
      break;
    }
    case 'okey': {
      const r = next.result;
      if (!justEnded || r?.winner == null) break;
      const key = ({ okey: 'okeyFinish', pairs: 'pairsFinish', pairsOkey: 'pairsOkeyFinish' } as Record<string, HighlightKey>)[r.kind] ?? 'handWin';
      out.push({ seat: r.winner, key, score: FINISH[key] ?? 10 });
      break;
    }
    case 'okey101': {
      // El berabere bitse de "101'i actin" ozeti kalir
      if (prev.handNo === next.handNo) next.opened.forEach((o: unknown, seat: number) => o && !prev.opened[seat] && out.push({ seat, key: 'opened', score: 5 }));
      const r = next.result;
      if (!justEnded || r?.winner == null) break;
      const key: HighlightKey = r.pairsFinish && r.okeyFinish ? 'pairsOkeyFinish' : r.okeyFinish ? 'okeyFinish' : r.elden ? 'elden' : r.pairsFinish ? 'pairsFinish' : 'handWin';
      out.push({ seat: r.winner, key, score: FINISH[key] ?? 10 });
      break;
    }
    case 'batak': {
      const h = next.lastHand;
      if (!justEnded || !h) break;
      h.tricks.forEach((n: number, seat: number) => {
        if (seat === h.bidder && h.made) out.push({ seat, key: 'bidMade', n: h.bid, score: 100 + h.bid });
        else if (n >= 3) out.push({ seat, key: 'tricks', n, score: n });
      });
      break;
    }
    case 'poker': {
      const r = next.result;
      if (!justEnded || !r) break;
      r.net.forEach((n: number, seat: number) => {
        if (n <= 0) return;
        const hand = r.showdown ? r.shown.find((x: any) => x.seat === seat)?.hand : undefined;
        out.push({ seat, key: 'pot', n, ...(hand ? { x: hand } : {}), score: n });
      });
      break;
    }
    case 'bilardo': {
      const r = next.lastShot;
      if (!r || r === prev.lastShot) break;
      if (r.eightResult === 'win') out.push({ seat: r.shooter, key: 'eightWin', score: 100 });
      const g = next.groups[r.shooter];
      const own = r.foul ? 0 : r.pocketed.filter((b: number) => b !== 0 && b !== 8 && (!g || groupOf(b) === g)).length;
      if (own > 0) out.push({ seat: r.shooter, key: 'balls', n: own, score: own });
      break;
    }
    case 'satranc': {
      if (next.moves.length <= prev.moves.length) break;
      const whiteMoved = next.moves.length % 2 === 1;
      const seat = whiteMoved ? next.white : 1 - next.white;
      if (next.result?.reason === 'checkmate' && next.result.winner === seat) out.push({ seat, key: 'mate', n: Math.ceil(next.moves.length / 2), score: 100 });
      if (next.moves.at(-1).length === 5) out.push({ seat, key: 'promote', score: 20 });
      const a = pieces(prev.fen);
      const b = pieces(next.fen);
      for (const p of ['q', 'r', 'b', 'n']) {
        const k = whiteMoved ? p : p.toUpperCase();
        if ((b[k] ?? 0) < (a[k] ?? 0)) out.push({ seat, key: 'capture', x: p, score: PIECE[p] });
      }
      break;
    }
    case 'rulet': {
      if (!next.last || next.last === prev.last || prev.phase !== 'bet') break;
      next.last.seats.forEach((r: any, seat: number) => r.net > 0 && out.push({ seat, key: 'wheelWin', n: r.net, score: r.net }));
      break;
    }
  }
  return out;
}

/** Koltuklarin oyun ici puani (oyun bittiginde). */
export function finalPoints(game: GameId, s: any): number[] | null {
  switch (game) {
    case 'pisti':
      return Array.from({ length: s.config.players }, (_, i) => s.totals[pistiSide(s.config, i)] ?? 0);
    case 'tavla':
      return s.score;
    case 'okey':
      return s.points;
    case 'okey101':
    case 'batak':
      return s.scores;
    case 'poker':
      return s.stacks;
    case 'rulet':
      return s.points;
    case 'bilardo':
      return [0, 1].map((p) => {
        const g = s.groups[p];
        return g ? 7 - s.world.balls.filter((b: any) => b.inPlay && groupOf(b.n) === g).length : 0;
      });
    default:
      return null;
  }
}

/** Yeni durumu ozete isler; degisiklik yoksa null (gereksiz yazma olmasin). */
export function mergeHighlights(cur: RoomHighlights | null | undefined, game: GameId, prev: any, next: any, over: boolean): RoomHighlights | null {
  const best = { ...(cur?.best ?? {}) };
  let changed = false;
  for (const { seat, ...h } of findHighlights(game, prev, next)) {
    const k = String(seat);
    if (best[k] && best[k].score >= h.score) continue;
    best[k] = h;
    changed = true;
  }
  if (!over) return changed ? { best } : null;
  const pts = finalPoints(game, next);
  return { best, ...(pts ? { points: Object.fromEntries(pts.map((n, i) => [String(i), n])) } : {}) };
}
