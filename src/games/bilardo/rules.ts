// 8 top (Amerikan) bilardo kurallari.
// - Duz toplar 1-7, cizgili 9-15, en son 8.
// - Acistan sonra masa "acik"tir; ilk gecerli sokulan topun grubu oyuncuya verilir.
// - Kendi grubundan top sokan (faul yapmadan) tekrar oynar.
// - Fauller: beyaz topun deliğe girmesi, hicbir topa degmemek, ilk degilen topun yanlis grup olmasi
//   (acik masada 8'e ilk vurmak dahil). Faulde rakibe elde top (beyazi istedigi yere koyar).
// - 8: kendi grubunu bitirdikten sonra faulsuz sokulursa kazanir; erken ya da faulle sokulursa kaybeder.
//   Acista 8 duserse yerine konur.

import { canPlaceCue, R, W, H, type Ball, type ShotEvents, type World } from './physics';
import type { Rng } from '../cards';

export type Group = 'solids' | 'stripes';
export type Player = 0 | 1;

export interface PoolState {
  world: World;
  turn: Player;
  groups: [Group | null, Group | null];
  phase: 'aim' | 'gameOver';
  ballInHand: boolean;
  /** Acis atisi mi (beyaz sadece baslangic cizgisinin gerisine konabilir) */
  isBreak: boolean;
  winner: Player | null;
  lastShot: ShotResult | null;
  shotNo: number;
}

export interface ShotResult {
  shooter: Player;
  foul: FoulKind | null;
  pocketed: number[];
  keepsTurn: boolean;
  assigned: Group | null;
  eightResult: 'win' | 'lose' | 'respot' | null;
}

export type FoulKind = 'scratch' | 'noContact' | 'wrongFirst';

export const isSolid = (n: number) => n >= 1 && n <= 7;
export const isStripe = (n: number) => n >= 9 && n <= 15;
export const groupOf = (n: number): Group | null => (isSolid(n) ? 'solids' : isStripe(n) ? 'stripes' : null);
export const HEAD_X = W / 4; // acis cizgisi
export const FOOT = { x: (W * 3) / 4, y: H / 2 };

export function rack(rng: Rng): World {
  const balls: Ball[] = [{ n: 0, x: HEAD_X, y: H / 2, vx: 0, vy: 0, inPlay: true, roll: 0 }];
  // Ucgen: 5 sira. 8 ortada (3. sira ortasi), arka koselerde bir duz bir cizgili.
  const others = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const dx = R * Math.sqrt(3) + 0.02;
  const positions: { x: number; y: number }[] = [];
  for (let row = 0; row < 5; row++) {
    for (let k = 0; k <= row; k++) positions.push({ x: FOOT.x + row * dx, y: FOOT.y + (k - row / 2) * (2 * R + 0.02) });
  }
  const order: number[] = Array(15).fill(0);
  order[4] = 8; // 3. siranin ortasi
  // arka koseler: indeks 10 ve 14
  const solid = others.findIndex(isSolid);
  order[10] = others.splice(solid, 1)[0];
  const stripe = others.findIndex(isStripe);
  order[14] = others.splice(stripe, 1)[0];
  for (let i = 0; i < 15; i++) if (order[i] === 0) order[i] = others.shift()!;
  positions.forEach((p, i) => balls.push({ n: order[i], x: p.x, y: p.y, vx: 0, vy: 0, inPlay: true, roll: rng() * 6 }));
  return { balls };
}

export function newMatch(rng: Rng, starter: Player = 0): PoolState {
  return { world: rack(rng), turn: starter, groups: [null, null], phase: 'aim', ballInHand: true, isBreak: true, winner: null, lastShot: null, shotNo: 0 };
}

const other = (p: Player): Player => (p === 0 ? 1 : 0);

/** Oyuncunun simdi hedeflemesi gereken toplar. */
export function targets(s: PoolState, p: Player = s.turn): number[] {
  const live = s.world.balls.filter((b) => b.inPlay && b.n !== 0).map((b) => b.n);
  const g = s.groups[p];
  if (!g) return live.filter((n) => n !== 8);
  const own = live.filter((n) => groupOf(n) === g);
  return own.length ? own : [8];
}

export const groupCleared = (s: PoolState, p: Player) => {
  const g = s.groups[p];
  return !!g && !s.world.balls.some((b) => b.inPlay && groupOf(b.n) === g);
};

/** Elde topta beyaz bu noktaya konabilir mi? (Acista sadece baslangic cizgisinin gerisi) */
export function validCuePlacement(s: PoolState, x: number, y: number): boolean {
  if (s.isBreak && x > HEAD_X) return false;
  return canPlaceCue(s.world, x, y);
}

export function placeCue(s: PoolState, x: number, y: number): PoolState {
  if (!s.ballInHand) throw new Error('no ball in hand');
  if (!validCuePlacement(s, x, y)) throw new Error('invalid placement');
  const balls = s.world.balls.map((b) => (b.n === 0 ? { ...b, x, y, inPlay: true, vx: 0, vy: 0 } : b));
  return { ...s, world: { balls } };
}

/** Atis bittikten sonra (toplar durunca) kurallari uygular. */
export function resolveShot(before: PoolState, after: World, ev: ShotEvents): PoolState {
  const p = before.turn;
  const pocketed = ev.pocketed.slice();
  let foul: FoulKind | null = null;
  const cuePocketed = pocketed.includes(0);
  if (cuePocketed) foul = 'scratch';
  else if (ev.firstContact === null) foul = 'noContact';
  else if (!before.isBreak) {
    const legal = targets(before, p);
    if (!legal.includes(ev.firstContact)) foul = 'wrongFirst';
  }

  let groups: [Group | null, Group | null] = [before.groups[0], before.groups[1]];
  let assigned: Group | null = null;
  const objPocketed = pocketed.filter((n) => n !== 0 && n !== 8);

  // 8 topu
  let eightResult: ShotResult['eightResult'] = null;
  const balls = after.balls.map((b) => ({ ...b }));
  if (pocketed.includes(8)) {
    if (before.isBreak) {
      eightResult = 'respot';
      const eight = balls.find((b) => b.n === 8)!;
      let x = FOOT.x;
      while (!canPlaceCue({ balls: balls.filter((b) => b.n !== 8) }, x, FOOT.y) && x < W - R) x += 2 * R;
      Object.assign(eight, { x, y: FOOT.y, inPlay: true, vx: 0, vy: 0 });
    } else {
      const wasCleared = groupCleared(before, p);
      eightResult = wasCleared && !foul ? 'win' : 'lose';
    }
  }

  // Grup belirleme (acis disinda, faulsuz ve masa acikken)
  if (!before.isBreak && !foul && !groups[p] && objPocketed.length) {
    const g = groupOf(objPocketed[0])!;
    assigned = g;
    groups = p === 0 ? [g, g === 'solids' ? 'stripes' : 'solids'] : [g === 'solids' ? 'stripes' : 'solids', g];
  }

  if (cuePocketed) {
    const cue = balls.find((b) => b.n === 0)!;
    cue.inPlay = false;
  }

  const world = { balls };
  if (eightResult === 'win' || eightResult === 'lose') {
    const winner = eightResult === 'win' ? p : other(p);
    return {
      ...before,
      world,
      groups,
      phase: 'gameOver',
      ballInHand: false,
      isBreak: false,
      winner,
      shotNo: before.shotNo + 1,
      lastShot: { shooter: p, foul, pocketed, keepsTurn: false, assigned, eightResult },
    };
  }

  const ownGroup = groups[p];
  const pocketedOwn = before.isBreak ? objPocketed.length > 0 : ownGroup ? objPocketed.some((n) => groupOf(n) === ownGroup) : objPocketed.length > 0;
  const keepsTurn = !foul && pocketedOwn;
  return {
    ...before,
    world,
    groups,
    turn: keepsTurn ? p : other(p),
    ballInHand: !!foul,
    isBreak: false,
    shotNo: before.shotNo + 1,
    lastShot: { shooter: p, foul, pocketed, keepsTurn, assigned, eightResult },
  };
}
