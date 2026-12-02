// Bilardo botu: "hayalet top" yontemiyle duz vuruslari bulur, en iyilerini simule ederek dogrular.
import type { Rng } from '../cards';
import { canPlaceCue, POCKETS, R, simulate, strike, W, H, type World } from './physics';
import { groupOf, HEAD_X, resolveShot, targets, validCuePlacement, type PoolState } from './rules';

export type BotLevel = 'easy' | 'normal';

export interface Shot {
  dx: number;
  dy: number;
  power: number;
}

interface Cand {
  shot: Shot;
  score: number;
}

/** p1-p2 dogru parcasi uzerinde (kendisi haric) top var mi? */
function pathClear(w: World, x1: number, y1: number, x2: number, y2: number, ignore: number[]): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return true;
  for (const b of w.balls) {
    if (!b.inPlay || ignore.includes(b.n)) continue;
    let t = ((b.x - x1) * dx + (b.y - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = x1 + dx * t - b.x;
    const py = y1 + dy * t - b.y;
    if (px * px + py * py < (2 * R) * (2 * R) * 0.98) return false;
  }
  return true;
}

function candidates(s: PoolState, cue: { x: number; y: number }): Cand[] {
  const w = s.world;
  const out: Cand[] = [];
  for (const n of targets(s)) {
    const b = w.balls.find((x) => x.n === n && x.inPlay);
    if (!b) continue;
    for (const p of POCKETS) {
      const tx = p.x - b.x;
      const ty = p.y - b.y;
      const td = Math.sqrt(tx * tx + ty * ty);
      const ux = tx / td;
      const uy = ty / td;
      const gx = b.x - ux * 2 * R; // hayalet top
      const gy = b.y - uy * 2 * R;
      const cx = gx - cue.x;
      const cy = gy - cue.y;
      const cd = Math.sqrt(cx * cx + cy * cy);
      if (cd < 1) continue;
      const cos = (cx * ux + cy * uy) / cd;
      if (cos < 0.3) continue; // cok ince kesme
      if (!pathClear(w, cue.x, cue.y, gx, gy, [0, n])) continue;
      if (!pathClear(w, b.x, b.y, p.x, p.y, [0, n])) continue;
      const power = Math.min(1, 0.22 + (cd + td) / 520 + (1 - cos) * 0.25);
      out.push({ shot: { dx: cx / cd, dy: cy / cd, power }, score: cos * 3 - (cd + td) / 220 });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

function cuePos(s: PoolState) {
  const c = s.world.balls.find((b) => b.n === 0)!;
  return { x: c.x, y: c.y };
}

/** Elde topta beyazi koyacak yeri secer. */
export function choosePlacement(s: PoolState, rng: Rng): { x: number; y: number } {
  if (s.isBreak) return { x: HEAD_X - 4, y: H / 2 + (rng() - 0.5) * 30 };
  let best: { x: number; y: number; score: number } | null = null;
  for (const n of targets(s)) {
    const b = s.world.balls.find((x) => x.n === n && x.inPlay);
    if (!b) continue;
    for (const p of POCKETS) {
      const tx = p.x - b.x;
      const ty = p.y - b.y;
      const td = Math.sqrt(tx * tx + ty * ty);
      const ux = tx / td;
      const uy = ty / td;
      for (const back of [22, 34, 48]) {
        const x = b.x - ux * (2 * R + back);
        const y = b.y - uy * (2 * R + back);
        if (!validCuePlacement(s, x, y)) continue;
        if (!pathClear(s.world, x, y, b.x - ux * 2 * R, b.y - uy * 2 * R, [0, n])) continue;
        if (!pathClear(s.world, b.x, b.y, p.x, p.y, [0, n])) continue;
        const score = -td / 200 - back / 300 + rng() * 0.05;
        if (!best || score > best.score) best = { x, y, score };
      }
    }
  }
  if (best) return { x: best.x, y: best.y };
  // bos herhangi bir yer
  for (let k = 0; k < 200; k++) {
    const x = R + rng() * (W - 2 * R);
    const y = R + rng() * (H - 2 * R);
    if (validCuePlacement(s, x, y)) return { x, y };
  }
  return { x: HEAD_X, y: H / 2 };
}

export function chooseShot(s: PoolState, rng: Rng, level: BotLevel = 'normal'): Shot {
  if (s.isBreak) {
    const c = cuePos(s);
    const dx = s.world.balls.find((b) => b.n !== 0)!.x - c.x;
    const target = { x: (W * 3) / 4, y: H / 2 + (rng() - 0.5) * 1.2 };
    const tx = target.x - c.x;
    const ty = target.y - c.y;
    const d = Math.sqrt(tx * tx + ty * ty) || dx;
    return { dx: tx / d, dy: ty / d, power: 0.95 };
  }
  const cue = cuePos(s);
  const cands = candidates(s, cue).slice(0, 6);
  const noise = level === 'easy' ? 0.035 : 0.01;
  let best: { shot: Shot; v: number } | null = null;
  for (const c of cands) {
    const sim = simulate(strike(s.world, c.shot.dx, c.shot.dy, c.shot.power));
    const res = resolveShot(s, sim.world, sim.events);
    let v = c.score;
    if (res.phase === 'gameOver') v += res.winner === s.turn ? 100 : -100;
    else if (res.lastShot?.foul) v -= 8;
    else if (res.lastShot?.keepsTurn) v += 10;
    if (!best || v > best.v) best = { shot: c.shot, v };
    if (v >= 10) break;
  }
  let shot: Shot;
  if (best && best.v > -50) shot = best.shot;
  else {
    // Guvenli vurus: en yakin hedef topa orta guc
    const t = targets(s)
      .map((n) => s.world.balls.find((b) => b.n === n && b.inPlay)!)
      .filter(Boolean)
      .sort((a, b) => (a.x - cue.x) ** 2 + (a.y - cue.y) ** 2 - ((b.x - cue.x) ** 2 + (b.y - cue.y) ** 2))[0];
    const tx = (t?.x ?? W / 2) - cue.x;
    const ty = (t?.y ?? H / 2) - cue.y;
    const d = Math.sqrt(tx * tx + ty * ty) || 1;
    shot = { dx: tx / d, dy: ty / d, power: 0.45 };
  }
  // insan gibi kucuk nisan hatasi
  const a = (rng() - 0.5) * 2 * noise;
  const ca = 1 - (a * a) / 2;
  const sa = a;
  return { dx: shot.dx * ca - shot.dy * sa, dy: shot.dx * sa + shot.dy * ca, power: shot.power };
}

export const _test = { candidates, pathClear, canPlaceCue, groupOf };
