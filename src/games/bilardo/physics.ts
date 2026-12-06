// Bilardo fizigi - hafif, belirlenimci (deterministic) 2B simulasyon.
// Birimler: santimetre ve saniye. Masa oyun alani 254 x 127 cm (9 ft masa), top yaricapi 2.86 cm.
// Ayni girdiyle her cihazda ayni sonucu verir: sadece + - * / ve sqrt kullanilir, sabit zaman adimi.

export const W = 254;
export const H = 127;
export const R = 2.86;
export const DT = 1 / 240; // sabit adim

const ROLL_DECEL = 55; // cm/s^2 - cuha surtunmesi
const DRAG = 0.12; // hiza bagli ek yavaslama
const BALL_E = 0.95; // top-top carpismasi esneklik
const RAIL_E = 0.75; // bant esneklik
const STOP_V = 0.6; // bu hizin altinda top durur
export const MAX_POWER = 680; // cm/s (sert vurus)

export interface Ball {
  n: number; // 0 = beyaz (isaret topu), 1-15
  x: number;
  y: number;
  vx: number;
  vy: number;
  inPlay: boolean;
  /** Gorsel: yuvarlanma acisi (numaranin donmesi icin) */
  roll: number;
}

export interface Pocket {
  x: number;
  y: number;
  r: number;
}

// Delik noktalari biraz masa disinda; yakalama yaricapi icinde top merkezi girerse deliğe duser.
export const POCKETS: Pocket[] = [
  { x: -1.2, y: -1.2, r: 6.2 },
  { x: W / 2, y: -2.4, r: 5.6 },
  { x: W + 1.2, y: -1.2, r: 6.2 },
  { x: -1.2, y: H + 1.2, r: 6.2 },
  { x: W / 2, y: H + 2.4, r: 5.6 },
  { x: W + 1.2, y: H + 1.2, r: 6.2 },
];
export const CORNER_MOUTH = 8.2; // kose agzi: bant yok
export const SIDE_MOUTH = 6.4; // yan delik agzi (yarim genislik)

export interface ShotEvents {
  firstContact: number | null; // beyazin ilk degdigi top
  pocketed: number[]; // sirayla deliğe giren toplar
  railAfterContact: boolean;
  /** Ses icin (istege bagli): carpisma turu ve siddeti (cm/s). */
  hits?: { kind: 'ball' | 'rail'; v: number }[];
}

export interface World {
  balls: Ball[];
}

export const cloneWorld = (w: World): World => ({ balls: w.balls.map((b) => ({ ...b })) });

export const moving = (w: World) => w.balls.some((b) => b.inPlay && (b.vx !== 0 || b.vy !== 0));

/** Beyaza vurus: aci (dx,dy birim vektor) ve guc 0..1 */
export function strike(w: World, dx: number, dy: number, power: number): World {
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const v = Math.max(0.02, Math.min(1, power)) * MAX_POWER;
  const next = cloneWorld(w);
  const cue = next.balls.find((b) => b.n === 0)!;
  cue.vx = (dx / len) * v;
  cue.vy = (dy / len) * v;
  return next;
}

function nearCornerMouth(x: number, y: number) {
  return (x < CORNER_MOUTH || x > W - CORNER_MOUTH) && (y < CORNER_MOUTH || y > H - CORNER_MOUTH);
}

/** Tek sabit adim. events'e olaylari ekler. Dunyayi yerinde degistirir (performans icin). */
export function step(w: World, ev: ShotEvents) {
  const balls = w.balls;
  // 1) Hareket + surtunme
  for (const b of balls) {
    if (!b.inPlay || (b.vx === 0 && b.vy === 0)) continue;
    const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    const dec = (ROLL_DECEL + DRAG * sp) * DT;
    if (sp <= dec || sp < STOP_V) {
      b.vx = 0;
      b.vy = 0;
      continue;
    }
    const k = (sp - dec) / sp;
    b.vx *= k;
    b.vy *= k;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.roll += (sp * DT) / R;
  }
  // 2) Delikler
  for (const b of balls) {
    if (!b.inPlay) continue;
    for (const p of POCKETS) {
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      if (dx * dx + dy * dy < p.r * p.r) {
        b.inPlay = false;
        b.vx = 0;
        b.vy = 0;
        ev.pocketed.push(b.n);
        break;
      }
    }
  }
  // 3) Bantlar (delik agizlarinda bant yok)
  for (const b of balls) {
    if (!b.inPlay) continue;
    const corner = nearCornerMouth(b.x, b.y);
    const sideMouth = Math.abs(b.x - W / 2) < SIDE_MOUTH;
    let hit = false;
    if (b.x < R && !corner) {
      b.x = R + (R - b.x);
      b.vx = -b.vx * RAIL_E;
      hit = true;
    } else if (b.x > W - R && !corner) {
      b.x = W - R - (b.x - (W - R));
      b.vx = -b.vx * RAIL_E;
      hit = true;
    }
    if (b.y < R && !corner && !sideMouth) {
      b.y = R + (R - b.y);
      b.vy = -b.vy * RAIL_E;
      hit = true;
    } else if (b.y > H - R && !corner && !sideMouth) {
      b.y = H - R - (b.y - (H - R));
      b.vy = -b.vy * RAIL_E;
      hit = true;
    }
    // Delik agzinda masadan cok uzaklasan top: en yakin deliğe duser
    if (b.x < -R * 2 || b.x > W + R * 2 || b.y < -R * 2 || b.y > H + R * 2) {
      b.inPlay = false;
      b.vx = 0;
      b.vy = 0;
      ev.pocketed.push(b.n);
      continue;
    }
    if (hit && ev.firstContact !== null) ev.railAfterContact = true;
    if (hit && ev.hits) ev.hits.push({ kind: 'rail', v: Math.sqrt(b.vx * b.vx + b.vy * b.vy) });
  }
  // 4) Top-top carpismalari
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (!a.inPlay) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (!b.inPlay) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 2 * R;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      // ust uste binmeyi coz
      const overlap = (min - d) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      // normal yondeki hizlari degis (esit kutle)
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const imp = ((1 + BALL_E) / 2) * rel;
      if (ev.hits) ev.hits.push({ kind: 'ball', v: rel });
      a.vx -= imp * nx;
      a.vy -= imp * ny;
      b.vx += imp * nx;
      b.vy += imp * ny;
      if (ev.firstContact === null) {
        if (a.n === 0) ev.firstContact = b.n;
        else if (b.n === 0) ev.firstContact = a.n;
      }
    }
  }
}

export const newEvents = (): ShotEvents => ({ firstContact: null, pocketed: [], railAfterContact: false });

/** Atisi sonuna kadar simule eder (bot planlama ve testler icin). */
export function simulate(w0: World, maxSeconds = 25): { world: World; events: ShotEvents; seconds: number } {
  const w = cloneWorld(w0);
  const ev = newEvents();
  const maxSteps = Math.round(maxSeconds / DT);
  let i = 0;
  for (; i < maxSteps && moving(w); i++) step(w, ev);
  for (const b of w.balls) {
    b.vx = 0;
    b.vy = 0;
  }
  return { world: w, events: ev, seconds: i * DT };
}

/** Bir noktanin baska toplarla cakismadan beyaz konulabilecek yer olup olmadigi. */
export function canPlaceCue(w: World, x: number, y: number): boolean {
  if (x < R || x > W - R || y < R || y > H - R) return false;
  return w.balls.every((b) => b.n === 0 || !b.inPlay || (b.x - x) ** 2 + (b.y - y) ** 2 >= (2 * R + 0.2) ** 2);
}
