// Bilardo (8 top) sunucu adaptoru.
// Atisi sunucu hesaplar (ayni fizik kodu), sonucu ve atis bilgisini herkese yollar;
// istemci ayni atisi kendi ekraninda canlandirir, bitince sunucunun sonucuna oturur.
import type { Rng } from '../games/cards';
import { simulate, strike, type World } from '../games/bilardo/physics';
import { newMatch, placeCue, resolveShot, validCuePlacement, type PoolState } from '../games/bilardo/rules';
import { choosePlacement, chooseShot } from '../games/bilardo/bot';
import { GameRuleError, type GameAdapter } from './adapter';

export type BilardoConfig = Record<string, never>;

/** Son atis: istemcinin canlandirmasi icin (atistan onceki masa + vurus). */
export interface ShotReplay {
  seq: number;
  shooter: 0 | 1;
  before: World;
  dx: number;
  dy: number;
  power: number;
  /** Atisin suresi (ms): bot bir sonraki atisi bu canlandirma bitince yapar. */
  ms: number;
}

export type BilardoServerState = PoolState & { shot: ShotReplay | null; config: BilardoConfig };

export type BilardoAction = { type: 'shoot'; dx: number; dy: number; power: number; place?: { x: number; y: number } };

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);

/** Vurusu uygular: (elde topsa) beyazi koyar, simule eder, kurallari isletir. */
export function applyShot(s: BilardoServerState, seat: number, a: BilardoAction): BilardoServerState {
  if (s.phase !== 'aim') throw new GameRuleError('game over');
  if (seat !== s.turn) throw new GameRuleError('not your turn');
  if (a?.type !== 'shoot') throw new GameRuleError('unknown action');
  let dx = num(a.dx);
  let dy = num(a.dy);
  const power = num(a.power);
  if (Number.isNaN(dx) || Number.isNaN(dy) || Number.isNaN(power)) throw new GameRuleError('bad shot');
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1e-6) throw new GameRuleError('bad shot');
  dx /= len;
  dy /= len;
  const pw = Math.max(0.02, Math.min(1, power));

  let st: PoolState = s;
  if (a.place) {
    if (!s.ballInHand) throw new GameRuleError('no ball in hand');
    const x = num(a.place.x);
    const y = num(a.place.y);
    if (Number.isNaN(x) || Number.isNaN(y) || !validCuePlacement(s, x, y)) throw new GameRuleError('invalid placement');
    st = placeCue(s, x, y);
  }
  if (!st.world.balls.find((b) => b.n === 0)?.inPlay) throw new GameRuleError('cue not placed');

  const sim = simulate(strike(st.world, dx, dy, pw));
  const next = resolveShot(st, sim.world, sim.events);
  return {
    ...next,
    config: s.config,
    shot: { seq: (s.shot?.seq ?? 0) + 1, shooter: seat as 0 | 1, before: st.world, dx, dy, power: pw, ms: Math.round(sim.seconds * 1000) },
  };
}

/** Bot ya da sure dolunca: elde topsa yer secer, sonra vurur. */
export function botShot(s: PoolState, rng: Rng, level: 'easy' | 'normal' = 'normal'): BilardoAction {
  let st = s;
  let place: { x: number; y: number } | undefined;
  if (s.ballInHand) {
    place = choosePlacement(s, rng);
    try {
      st = placeCue(s, place.x, place.y);
    } catch {
      place = undefined;
    }
  }
  const shot = chooseShot(st, rng, level);
  return { type: 'shoot', dx: shot.dx, dy: shot.dy, power: shot.power, ...(place ? { place } : {}) };
}

export const bilardoAdapter: GameAdapter<BilardoServerState, BilardoAction, BilardoConfig> = {
  id: 'bilardo',
  normalizeConfig: () => ({}),
  seatsFor: () => 2,
  init: (config, rng) => ({ ...newMatch(rng, rng() < 0.5 ? 0 : 1), shot: null, config }),
  act: (s, seat, a) => applyShot(s, seat, a),
  publicView: (s) => s,
  privateView: () => null,
  turnOf: (s) => (s.phase === 'aim' ? s.turn : null),
  botAction: (s, _seat, rng, level = 'normal') => botShot(s, rng, level),
  autoAdvance: () => null,
  isOver: (s) => s.phase === 'gameOver',
  winners: (s) => (s.phase === 'gameOver' && s.winner !== null ? [s.winner] : []),
};
