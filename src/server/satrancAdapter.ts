// Satranc sunucu adaptoru. Durum sadece hamle listesidir (uci); her hamlede oyun bastan kurulur
// (kendi motorumuz, hizli). Beyazin hangi koltukta olacagi oyun basinda rastgele secilir.
import { Game, sqName } from '../games/satranc/engine';
import { bestMove } from '../games/satranc/ai';
import { GameRuleError, type GameAdapter } from './adapter';

export type SatrancConfig = Record<string, never>;
export type SatrancReason = 'checkmate' | 'stalemate' | 'insufficient' | 'fifty' | 'threefold' | 'resign';

export interface SatrancState {
  config: SatrancConfig;
  /** Beyazla oynayan koltuk (0 ya da 1). */
  white: 0 | 1;
  moves: string[];
  san: string[];
  fen: string;
  check: boolean;
  last: { from: string; to: string } | null;
  /** Bitti ise: kazanan koltuk (berabere: null) ve sebep. */
  result: { winner: number | null; reason: SatrancReason } | null;
}

export type SatrancAction = { type: 'move'; uci: string } | { type: 'resign' };

/** Sunucuda bot dusunme suresi (Edge Function CPU siniri icin kisa). */
const BOT_MS = 450;

function rebuild(s: SatrancState): Game {
  const g = new Game();
  for (const u of s.moves) if (!g.play(u)) throw new GameRuleError('corrupt state');
  return g;
}

/** Koltuga gore taraf: 1 beyaz, -1 siyah. */
export const sideOf = (s: SatrancState, seat: number) => (seat === s.white ? 1 : -1);
const seatOf = (s: SatrancState, side: number) => (side === 1 ? s.white : 1 - s.white);

function snapshot(s: SatrancState, g: Game): SatrancState {
  const st = g.status();
  const lastP = g.played[g.played.length - 1];
  return {
    ...s,
    moves: g.played.map((p) => p.uci),
    san: g.played.map((p) => p.san),
    fen: g.pos.fen(),
    check: !st.over && st.check,
    last: lastP ? { from: sqName(lastP.move.from), to: sqName(lastP.move.to) } : null,
    result: st.over ? { winner: st.winner === 0 ? null : seatOf(s, st.winner), reason: st.reason } : null,
  };
}

export const satrancAdapter: GameAdapter<SatrancState, SatrancAction, SatrancConfig> = {
  id: 'satranc',
  normalizeConfig: () => ({}),
  seatsFor: () => 2,
  init: (config, rng) => snapshot({ config, white: rng() < 0.5 ? 0 : 1, moves: [], san: [], fen: '', check: false, last: null, result: null }, new Game()),
  act: (s, seat, a) => {
    if (s.result) throw new GameRuleError('game over');
    if (seat !== 0 && seat !== 1) throw new GameRuleError('bad seat');
    const g = rebuild(s);
    if (a?.type === 'resign') {
      g.resign(sideOf(s, seat) as 1 | -1);
      return snapshot(s, g);
    }
    if (a?.type !== 'move' || typeof a.uci !== 'string') throw new GameRuleError('unknown action');
    if (g.pos.turn !== sideOf(s, seat)) throw new GameRuleError('not your turn');
    if (!g.play(a.uci)) throw new GameRuleError('illegal move');
    return snapshot(s, g);
  },
  publicView: (s) => s,
  privateView: () => null,
  turnOf: (s) => {
    if (s.result) return null;
    return seatOf(s, s.moves.length % 2 === 0 ? 1 : -1);
  },
  botAction: (s, _seat, rng, level = 'normal') => {
    const t = bestMove(s.fen, level, rng, { maxMs: BOT_MS });
    if (!t) throw new GameRuleError('no moves');
    return { type: 'move', uci: t.uci };
  },
  autoAdvance: () => null,
  isOver: (s) => !!s.result,
  isDraw: (s) => !!s.result && s.result.winner === null,
  winners: (s) => (s.result && s.result.winner !== null ? [s.result.winner] : []),
};
