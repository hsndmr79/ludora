// 101 Okey sunucu adaptoru.
import type { Rng } from '../games/cards';
import { isJoker, type Tile } from '../games/okey/tiles';
import {
  attach,
  discard,
  discardPenalty,
  drawPile,
  layMeld,
  layMelds,
  newGame,
  nextHand,
  Okey101Error,
  open,
  returnDiscard,
  swapOkey,
  takeDiscard,
  type Okey101Config,
  type Okey101State,
} from '../games/okey101/engine';
import { planDraw, planPlay, type BotAction } from '../games/okey101/bot';
import { pickRounds } from '../games/rounds';
import { GameRuleError, type GameAdapter } from './adapter';

export type Okey101Action = BotAction | { type: 'nextHand' };

export type Okey101Public = Omit<Okey101State, 'hands' | 'pile'> & { handCounts: number[]; pileCount: number };

function apply(s: Okey101State, seat: number, a: Okey101Action, rng: Rng): Okey101State {
  try {
    switch (a?.type) {
      case 'draw':
        return drawPile(s, seat);
      case 'take':
        return takeDiscard(s, seat);
      case 'return':
        return returnDiscard(s, seat);
      case 'open':
        if (!Array.isArray(a.groups) || a.groups.some((g) => !Array.isArray(g))) throw new GameRuleError('bad groups');
        return open(s, seat, a.groups.map((g) => g.map(String)), a.kind === 'pairs' ? 'pairs' : 'melds');
      case 'lay':
        return layMeld(s, seat, (a.ids ?? []).map(String));
      case 'layMany':
        if (!Array.isArray(a.groups) || a.groups.length > 10 || a.groups.some((g) => !Array.isArray(g))) throw new GameRuleError('bad groups');
        return layMelds(s, seat, a.groups.map((g) => g.map(String)));
      case 'attach':
        return attach(s, seat, String(a.tileId), Number(a.meldId));
      case 'swap':
        return swapOkey(s, seat, String(a.tileId), Number(a.meldId));
      case 'discard':
        return discard(s, seat, String(a.tileId));
      case 'nextHand':
        if (s.phase !== 'handOver') throw new GameRuleError('hand not over');
        return nextHand(s, rng);
      default:
        throw new GameRuleError('unknown action');
    }
  } catch (e) {
    if (e instanceof Okey101Error) throw new GameRuleError(e.message);
    throw e;
  }
}

/** Her durumda uygulanabilen guvenli hamle (bot planlamasi basarisiz olursa). */
function safeAction(s: Okey101State, seat: number): Okey101Action {
  if (s.phase === 'draw') return { type: 'draw' };
  if (s.mustUse && !s.laidThisTurn) return { type: 'return' };
  const hand = s.hands[seat];
  const pool = hand.filter((t) => !isJoker(t, s.okey) && t.id !== s.mustUse);
  const safe = pool.filter((t) => discardPenalty(s, seat, t.id) === 0);
  const pick: Tile = (safe.length ? safe : pool.length ? pool : hand).slice().sort((a, b) => b.num - a.num)[0];
  return { type: 'discard', tileId: pick.id };
}

export const okey101Adapter: GameAdapter<Okey101State, Okey101Action, Okey101Config> = {
  id: 'okey101',
  normalizeConfig(raw) {
    const r = (raw ?? {}) as Partial<Okey101Config>;
    return { hands: pickRounds(r.hands), teams: !!r.teams, assist: r.assist !== false };
  },
  seatsFor: () => 4,
  init: (c, rng) => newGame(c, rng),
  act: (s, seat, a, rng) => apply(s, seat, a, rng),
  publicView(s): Okey101Public {
    const { hands, pile, ...rest } = s;
    return { ...rest, handCounts: hands.map((h) => h.length), pileCount: pile.length };
  },
  privateView: (s, seat) => ({ hand: s.hands[seat] ?? [] }),
  turnOf: (s) => (s.phase === 'draw' || s.phase === 'play' ? s.turn : null),
  botAction(s, seat, rng): Okey101Action {
    try {
      const a: Okey101Action = s.phase === 'draw' ? planDraw(s, seat) : planPlay(s, seat, rng)[0];
      apply(s, seat, a, rng); // uygulanabilir mi dene
      if (a.type === 'discard' && s.mustUse) return safeAction(s, seat);
      return a;
    } catch {
      return safeAction(s, seat);
    }
  },
  autoAdvance: (s, rng) => (s.phase === 'handOver' ? nextHand(s, rng) : null),
  isOver: (s) => s.phase === 'gameOver',
  tally: (prev, s) => (prev && prev.phase !== 'handOver' && prev.phase !== 'gameOver' && (s.phase === 'handOver' || s.phase === 'gameOver') && s.result?.winner != null && s.result.okeyFinish ? [{ seat: s.result.winner, key: 'okeyFinish' as const }] : []),
  // Takimli oyunda motor kazanan takimi (0 ya da 1) verir; koltuklar 0-2 ve 1-3
  winners: (s) => (s.phase !== 'gameOver' || s.winner === null ? [] : s.config.teams ? [s.winner, s.winner + 2] : [s.winner]),
};

/** Istemci: acik durum + kendi elinden masanin kullanacagi durum (rakip taslari yer tutucu). */
export function okey101ViewState(pub: Okey101Public, me: number, myHand: Tile[]): Okey101State {
  const dummy = (k: string): Tile => ({ id: k, color: 0, num: 1 });
  return {
    ...pub,
    hands: pub.handCounts.map((n, seat) => (seat === me ? myHand : Array.from({ length: n }, (_, i) => dummy(`h${seat}-${i}`)))),
    pile: Array.from({ length: pub.pileCount }, (_, i) => dummy(`p${i}`)),
  } as Okey101State;
}
