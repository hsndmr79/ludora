// Bilardo masasi cizimi (Canvas 2B). Dunya birimi santimetre; ekran donusumu View ile.
// Sabit katman (ahsap, cuha, cepler, elmaslar) yeniden boyutlanmada bir kez cizilir; her karede
// sadece toplar, golgeler, nisan cizgisi ve istaka cizilir (mobil GPU dostu: filtre yok).
import { CORNER_MOUTH, H, POCKETS, R, SIDE_MOUTH, W, type Ball, type World } from './physics';

/** Ahsap bant + cuha kenari (cm). */
export const RAIL = 11;
const CUSHION = 3.4;

export interface View {
  /** cm -> piksel */
  s: number;
  ox: number;
  oy: number;
  /** Telefon dikken masa 90 derece doner (uzun kenar dikey). */
  portrait: boolean;
  dpr: number;
  cw: number;
  ch: number;
}

/** Kapsayici boyutuna gore masa yerlesimi. */
export function makeView(cw: number, ch: number, dpr: number): View {
  const portrait = ch > cw * 1.05;
  const tw = W + RAIL * 2;
  const th = H + RAIL * 2;
  const sw = portrait ? th : tw;
  const sh = portrait ? tw : th;
  const s = Math.min(cw / sw, ch / sh);
  const ox = (cw - sw * s) / 2 + RAIL * s;
  const oy = (ch - sh * s) / 2 + RAIL * s;
  return { s, ox, oy, portrait, dpr, cw, ch };
}

/** Dunya koordinatlarini cizim donusumune uygular. */
export function applyWorld(ctx: CanvasRenderingContext2D, v: View) {
  const { s, dpr } = v;
  if (v.portrait) ctx.setTransform(0, s * dpr, -s * dpr, 0, (v.ox + s * H) * dpr, v.oy * dpr);
  else ctx.setTransform(s * dpr, 0, 0, s * dpr, v.ox * dpr, v.oy * dpr);
}

/** Ekran (CSS piksel) -> dunya (cm). */
export function toWorld(v: View, sx: number, sy: number) {
  if (v.portrait) return { x: (sy - v.oy) / v.s, y: H - (sx - v.ox) / v.s };
  return { x: (sx - v.ox) / v.s, y: (sy - v.oy) / v.s };
}

// ---------------- Sabit katman ----------------

/** Gemini ile cizilmis cep (pirinc kapak + deri ag). Yuklenince masa yeniden cizilir. */
const pocketImg: HTMLImageElement | null = typeof Image !== 'undefined' ? new Image() : null;
export const pocketReady: Promise<void> = pocketImg
  ? new Promise((res) => {
      pocketImg.onload = () => res();
      pocketImg.onerror = () => res();
      pocketImg.src = '/pool/pocket.webp';
    })
  : Promise.resolve();

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Ahsap, cuha, bantlar, cepler, altin kose kapaklari ve elmaslar. */
export function drawTable(ctx: CanvasRenderingContext2D, v: View) {
  ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  ctx.clearRect(0, 0, v.cw, v.ch);
  applyWorld(ctx, v);

  // Masa altina dusen golge
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  rr(ctx, -RAIL + 2, -RAIL + 4, W + RAIL * 2, H + RAIL * 2, 10);
  ctx.fill();

  // Ahsap cerceve (ceviz): dis kenara dogru koyulasan gradyan
  const wood = ctx.createLinearGradient(0, -RAIL, 0, H + RAIL);
  wood.addColorStop(0, '#6b3a1c');
  wood.addColorStop(0.08, '#4a2410');
  wood.addColorStop(0.5, '#3a1c0c');
  wood.addColorStop(0.92, '#4a2410');
  wood.addColorStop(1, '#6b3a1c');
  ctx.fillStyle = wood;
  rr(ctx, -RAIL, -RAIL, W + RAIL * 2, H + RAIL * 2, 9);
  ctx.fill();
  // Ahsap damarlari (ince, sabit desen)
  ctx.save();
  rr(ctx, -RAIL, -RAIL, W + RAIL * 2, H + RAIL * 2, 9);
  ctx.clip();
  for (let i = 0; i < 46; i++) {
    const y = -RAIL + ((i * 37) % (H + RAIL * 2));
    ctx.strokeStyle = i % 3 ? 'rgba(0,0,0,0.13)' : 'rgba(255,200,150,0.06)';
    ctx.lineWidth = 0.25 + (i % 4) * 0.12;
    ctx.beginPath();
    ctx.moveTo(-RAIL, y);
    ctx.bezierCurveTo(W * 0.3, y + ((i % 5) - 2) * 1.4, W * 0.7, y - ((i % 3) - 1) * 1.8, W + RAIL, y + 0.6);
    ctx.stroke();
  }
  // Ust kenar parlakligi (cila)
  const gloss = ctx.createLinearGradient(0, -RAIL, 0, -RAIL + 6);
  gloss.addColorStop(0, 'rgba(255,220,180,0.35)');
  gloss.addColorStop(1, 'rgba(255,220,180,0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(-RAIL, -RAIL, W + RAIL * 2, 6);
  ctx.restore();
  // Altin cizgi (kakma)
  ctx.strokeStyle = '#d9ae4f';
  ctx.lineWidth = 0.55;
  rr(ctx, -RAIL + 2.2, -RAIL + 2.2, W + RAIL * 2 - 4.4, H + RAIL * 2 - 4.4, 7);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,200,0.35)';
  ctx.lineWidth = 0.2;
  rr(ctx, -RAIL + 2.9, -RAIL + 2.9, W + RAIL * 2 - 5.8, H + RAIL * 2 - 5.8, 6.5);
  ctx.stroke();

  // Cuha (yesil kece) + lamba isigi
  const felt = ctx.createRadialGradient(W / 2, H / 2, 8, W / 2, H / 2, W * 0.62);
  felt.addColorStop(0, '#2f9a5f');
  felt.addColorStop(0.55, '#1f7b48');
  felt.addColorStop(1, '#13562f');
  ctx.fillStyle = felt;
  ctx.fillRect(-CUSHION, -CUSHION, W + CUSHION * 2, H + CUSHION * 2);
  // Kece dokusu: sabit tohumlu ince noktalar
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, 0.5, 0.5);
  }
  // Kenarlara dogru golge (vinyet)
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.62);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(-CUSHION, -CUSHION, W + CUSHION * 2, H + CUSHION * 2);

  // Bant lastikleri (cuha kapli, cep agizlarinda kesik)
  const cushions: [number, number, number, number, 'h' | 'v', number][] = [
    [CORNER_MOUTH, W / 2 - SIDE_MOUTH, -CUSHION, 0, 'h', 1],
    [W / 2 + SIDE_MOUTH, W - CORNER_MOUTH, -CUSHION, 0, 'h', 1],
    [CORNER_MOUTH, W / 2 - SIDE_MOUTH, H, H + CUSHION, 'h', -1],
    [W / 2 + SIDE_MOUTH, W - CORNER_MOUTH, H, H + CUSHION, 'h', -1],
    [-CUSHION, 0, CORNER_MOUTH, H - CORNER_MOUTH, 'v', 1],
    [W, W + CUSHION, CORNER_MOUTH, H - CORNER_MOUTH, 'v', -1],
  ];
  for (const [a, b, c, d, o, dir] of cushions) {
    const g = o === 'h' ? ctx.createLinearGradient(0, c, 0, d) : ctx.createLinearGradient(a, 0, b, 0);
    const dark = '#0f4a28';
    const lite = '#2a8a52';
    g.addColorStop(0, dir > 0 ? dark : lite);
    g.addColorStop(1, dir > 0 ? lite : dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    if (o === 'h') {
      const inner = dir > 0 ? d : c;
      const outer = dir > 0 ? c : d;
      ctx.moveTo(a - 1.6, outer);
      ctx.lineTo(b + 1.6, outer);
      ctx.lineTo(b, inner);
      ctx.lineTo(a, inner);
    } else {
      const inner = dir > 0 ? b : a;
      const outer = dir > 0 ? a : b;
      ctx.moveTo(outer, c - 1.6);
      ctx.lineTo(outer, d + 1.6);
      ctx.lineTo(inner, d);
      ctx.lineTo(inner, c);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Cepler: derin siyah cukur + deri ag kenari + altin/metal kapak
  for (const p of POCKETS) {
    const corner = p.r > 6;
    const px = corner ? (p.x < W / 2 ? -1.6 : W + 1.6) : p.x;
    const py = p.y < H / 2 ? (corner ? -1.6 : -2.6) : corner ? H + 1.6 : H + 2.6;
    const hr = corner ? 5.6 : 5.1;
    if (pocketImg?.complete && pocketImg.naturalWidth) {
      // gorselde kapak dis yaricapi kenarin ~%98'i; ic agiz ~%80'i
      const rad = (hr + 2.8) / 0.98;
      ctx.drawImage(pocketImg, px - rad, py - rad, rad * 2, rad * 2);
      continue;
    }
    // metal kapak (ahsap uzerinde)
    const cap = ctx.createRadialGradient(px - 1.5, py - 1.5, 1, px, py, hr + 3.4);
    cap.addColorStop(0, '#fff2c0');
    cap.addColorStop(0.45, '#d9ae4f');
    cap.addColorStop(0.8, '#8a6420');
    cap.addColorStop(1, '#4a3510');
    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.arc(px, py, hr + 3.2, 0, Math.PI * 2);
    ctx.fill();
    // cukur
    const hole = ctx.createRadialGradient(px, py, 0.5, px, py, hr);
    hole.addColorStop(0, '#000');
    hole.addColorStop(0.7, '#050403');
    hole.addColorStop(1, '#2a1a10');
    ctx.fillStyle = hole;
    ctx.beginPath();
    ctx.arc(px, py, hr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,170,0.35)';
    ctx.lineWidth = 0.35;
    ctx.stroke();
  }

  // Sedef elmaslar (nisan noktalari)
  const dia = (x: number, y: number) => {
    const g = ctx.createRadialGradient(x - 0.3, y - 0.3, 0.1, x, y, 1.1);
    g.addColorStop(0, '#fffdf4');
    g.addColorStop(1, '#b8c4c9');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, y - 1.1);
    ctx.lineTo(x + 0.8, y);
    ctx.lineTo(x, y + 1.1);
    ctx.lineTo(x - 0.8, y);
    ctx.closePath();
    ctx.fill();
  };
  for (let i = 1; i < 8; i++) {
    if (i === 4) continue;
    dia((W / 8) * i, -RAIL / 2 - 1);
    dia((W / 8) * i, H + RAIL / 2 + 1);
  }
  for (let i = 1; i < 4; i++) {
    dia(-RAIL / 2 - 1, (H / 4) * i);
    dia(W + RAIL / 2 + 1, (H / 4) * i);
  }

  // Acis cizgisi ve ucgen noktasi (hafif)
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.moveTo(W / 4, 0);
  ctx.lineTo(W / 4, H);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.arc((W * 3) / 4, H / 2, 0.6, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------- Toplar ----------------

export const BALL_COLORS: Record<number, string> = {
  1: '#f2c230',
  2: '#1f4fbf',
  3: '#d0302a',
  4: '#5b2a8a',
  5: '#f07a1a',
  6: '#1d7a3e',
  7: '#7a1f1f',
  8: '#141414',
};
export const colorOf = (n: number) => (n === 0 ? '#f7f3e6' : BALL_COLORS[n > 8 ? n - 8 : n]);

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** Topun yumusak temas golgesi (isik sol ustten). */
/** Toplar ekranda biraz daha iri cizilir (fizik ayni kalir): telefonda daha rahat gorunsun. */
const VIS = 1.14;

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, r = R * VIS) {
  const g = ctx.createRadialGradient(x + r * 0.35, y + r * 0.45, r * 0.2, x + r * 0.35, y + r * 0.45, r * 1.35);
  g.addColorStop(0, 'rgba(0,0,0,0.5)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x + r * 0.35, y + r * 0.45, r * 1.35, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Parlak recine top. Yuvarlanma hissi: numara diski ve cizgi bandi hareket yonunde
 * kayar (roll acisina gore); disk arka yuze gecince gorunmez.
 */
export function drawBall(ctx: CanvasRenderingContext2D, b: Ball, dir: number, scale = 1, labelUp = 0) {
  const r = R * scale * VIS;
  const { x, y, n } = b;
  const base = colorOf(n);
  const stripe = n > 8;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  // Govde
  const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05);
  const col = stripe ? '#f7f3e6' : base;
  body.addColorStop(0, shade(col, 0.35));
  body.addColorStop(0.55, col);
  body.addColorStop(1, shade(col, -0.45));
  ctx.fillStyle = body;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const ca = Math.cos(dir);
  const sa = Math.sin(dir);
  const ph = Math.sin(b.roll);
  const front = Math.cos(b.roll);
  // Cizgili top: hareket yonune dik renkli bant, yuvarlandikca kayar
  if (stripe) {
    ctx.save();
    ctx.translate(x + ca * ph * r * 0.55, y + sa * ph * r * 0.55);
    ctx.rotate(dir + Math.PI / 2);
    const band = ctx.createLinearGradient(0, -r, 0, r);
    band.addColorStop(0, shade(base, 0.3));
    band.addColorStop(0.5, base);
    band.addColorStop(1, shade(base, -0.4));
    ctx.fillStyle = band;
    ctx.fillRect(-r * 1.6, -r * 0.55 * (0.6 + 0.4 * Math.abs(front)), r * 3.2, r * 1.1 * (0.6 + 0.4 * Math.abs(front)));
    ctx.restore();
  }
  // Numara diski
  if (n !== 0 && front > -0.15) {
    const k = 0.55 + 0.45 * Math.max(0, front);
    const dx = x + ca * ph * r * 0.6;
    const dy = y + sa * ph * r * 0.6;
    ctx.fillStyle = '#fbf8ee';
    ctx.beginPath();
    ctx.ellipse(dx, dy, r * 0.56 * (ca * ca * k + sa * sa), r * 0.56 * (sa * sa * k + ca * ca), 0, 0, Math.PI * 2);
    ctx.fill();
    if (front > 0.35) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(labelUp);
      ctx.fillStyle = '#1b1b1b';
      ctx.font = `900 ${r * (n > 9 ? 0.72 : 0.84)}px system-ui, 'Segoe UI', Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(n), 0, r * 0.04);
      ctx.restore();
    }
  }
  // Beyaz topta kucuk kirmizi nokta (fildisi tasarim)
  if (n === 0 && front > 0) {
    ctx.fillStyle = 'rgba(200,40,40,0.55)';
    ctx.beginPath();
    ctx.arc(x + ca * ph * r * 0.6, y + sa * ph * r * 0.6, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  // Kenar koyulugu (kure hissi)
  const rim = ctx.createRadialGradient(x - r * 0.2, y - r * 0.25, r * 0.55, x, y, r * 1.02);
  rim.addColorStop(0, 'rgba(0,0,0,0)');
  rim.addColorStop(1, 'rgba(0,0,0,0.4)');
  ctx.fillStyle = rim;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  // Parlak isik (lamba yansimasi) + kucuk ikinci yansima
  const hl = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, 0, x - r * 0.38, y - r * 0.42, r * 0.55);
  hl.addColorStop(0, 'rgba(255,255,255,0.95)');
  hl.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hl;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.42, y + r * 0.5, r * 0.18, r * 0.09, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------- Nisan ----------------

export interface AimInfo {
  /** beyazin ilk temas noktasindaki "hayalet top" merkezi */
  ghost: { x: number; y: number } | null;
  hitBall: Ball | null;
  /** hedef topun gidecegi yon */
  objDir: { x: number; y: number } | null;
  /** beyazin temas sonrasi sapma yonu */
  cueDir: { x: number; y: number } | null;
  /** bant: carpma noktasi ve yansima yonu */
  rail: { x: number; y: number; rx: number; ry: number } | null;
}

/** Beyazdan (cx,cy) d yonune gonderilen topun ilk temasini bulur. */
export function castAim(w: World, cx: number, cy: number, dx: number, dy: number): AimInfo {
  let best = Infinity;
  let hit: Ball | null = null;
  for (const b of w.balls) {
    if (!b.inPlay || b.n === 0) continue;
    const fx = cx - b.x;
    const fy = cy - b.y;
    const bq = fx * dx + fy * dy;
    const c = fx * fx + fy * fy - 4 * R * R;
    const disc = bq * bq - c;
    if (disc < 0) continue;
    const t = -bq - Math.sqrt(disc);
    if (t > 0.01 && t < best) {
      best = t;
      hit = b;
    }
  }
  // Banta kadar mesafe
  let tr = Infinity;
  let nx = 0;
  let ny = 0;
  if (dx > 0) (tr = (W - R - cx) / dx), (nx = -1);
  else if (dx < 0) (tr = (R - cx) / dx), (nx = 1);
  if (dy > 0) {
    const t = (H - R - cy) / dy;
    if (t < tr) (tr = t), (nx = 0), (ny = -1);
  } else if (dy < 0) {
    const t = (R - cy) / dy;
    if (t < tr) (tr = t), (nx = 0), (ny = 1);
  }
  if (hit && best <= tr) {
    const gx = cx + dx * best;
    const gy = cy + dy * best;
    let ox = hit.x - gx;
    let oy = hit.y - gy;
    const ol = Math.hypot(ox, oy) || 1;
    ox /= ol;
    oy /= ol;
    // beyaz: hiz vektorunun temas normaline dik bileseni
    const dot = dx * ox + dy * oy;
    const tx = dx - dot * ox;
    const ty = dy - dot * oy;
    const tl = Math.hypot(tx, ty);
    const cueDir = tl > 0.02 ? { x: tx / tl, y: ty / tl } : null;
    return { ghost: { x: gx, y: gy }, hitBall: hit, objDir: { x: ox, y: oy }, cueDir, rail: null };
  }
  const px = cx + dx * tr;
  const py = cy + dy * tr;
  const rx = nx ? -dx : dx;
  const ry = ny ? -dy : dy;
  return { ghost: null, hitBall: null, objDir: null, cueDir: null, rail: { x: px, y: py, rx, ry } };
}

export function drawAim(ctx: CanvasRenderingContext2D, cx: number, cy: number, dx: number, dy: number, a: AimInfo, legal: boolean) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([1.6, 1.4]);
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  const end = a.ghost ?? a.rail!;
  ctx.beginPath();
  ctx.moveTo(cx + dx * R, cy + dy * R);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
  ctx.setLineDash([]);
  if (a.ghost) {
    // hayalet top
    ctx.strokeStyle = legal ? 'rgba(255,255,255,0.85)' : 'rgba(255,110,90,0.95)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.arc(a.ghost.x, a.ghost.y, R, 0, Math.PI * 2);
    ctx.stroke();
    if (!legal) {
      ctx.beginPath();
      ctx.moveTo(a.ghost.x - R * 0.6, a.ghost.y - R * 0.6);
      ctx.lineTo(a.ghost.x + R * 0.6, a.ghost.y + R * 0.6);
      ctx.moveTo(a.ghost.x + R * 0.6, a.ghost.y - R * 0.6);
      ctx.lineTo(a.ghost.x - R * 0.6, a.ghost.y + R * 0.6);
      ctx.stroke();
    }
    // hedef topun yolu (altin) ve beyazin sapmasi (beyaz, kisa)
    if (a.objDir && a.hitBall && legal) {
      const g = ctx.createLinearGradient(a.hitBall.x, a.hitBall.y, a.hitBall.x + a.objDir.x * 60, a.hitBall.y + a.objDir.y * 60);
      g.addColorStop(0, 'rgba(255,214,120,0.95)');
      g.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(a.hitBall.x + a.objDir.x * R, a.hitBall.y + a.objDir.y * R);
      ctx.lineTo(a.hitBall.x + a.objDir.x * 60, a.hitBall.y + a.objDir.y * 60);
      ctx.stroke();
    }
    if (a.cueDir) {
      const g = ctx.createLinearGradient(a.ghost.x, a.ghost.y, a.ghost.x + a.cueDir.x * 18, a.ghost.y + a.cueDir.y * 18);
      g.addColorStop(0, 'rgba(255,255,255,0.6)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      ctx.moveTo(a.ghost.x, a.ghost.y);
      ctx.lineTo(a.ghost.x + a.cueDir.x * 18, a.ghost.y + a.cueDir.y * 18);
      ctx.stroke();
    }
  } else if (a.rail) {
    // banttan sekme onizlemesi
    const g = ctx.createLinearGradient(a.rail.x, a.rail.y, a.rail.x + a.rail.rx * 30, a.rail.y + a.rail.ry * 30);
    g.addColorStop(0, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 0.45;
    ctx.setLineDash([1.6, 1.4]);
    ctx.beginPath();
    ctx.moveTo(a.rail.x, a.rail.y);
    ctx.lineTo(a.rail.x + a.rail.rx * 30, a.rail.y + a.rail.ry * 30);
    ctx.stroke();
  }
  ctx.restore();
}

const cueImg: HTMLImageElement | null = typeof Image !== 'undefined' ? new Image() : null;
if (cueImg) cueImg.src = '/pool/cue.webp';

/** Istaka: beyazin arkasinda, guce gore geri cekilmis. */
export function drawCue(ctx: CanvasRenderingContext2D, cx: number, cy: number, dx: number, dy: number, pull: number) {
  const gap = R + 1 + pull * 22;
  const len = 145;
  const sx = cx - dx * gap;
  const sy = cy - dy * gap;
  const ex = sx - dx * len;
  const ey = sy - dy * len;
  if (cueImg?.complete && cueImg.naturalWidth) {
    // Gemini ıstaka: gorselde uc sagda; +x eksenini nisan yonune cevir, ucu beyazin arkasina koy
    const th = (len * 28) / 900;
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(sx + 1.2, sy + 1.8);
    ctx.lineTo(ex + 1.2, ey + 1.8);
    ctx.stroke();
    ctx.translate(sx, sy);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.drawImage(cueImg, -len, -th / 2, len, th);
    ctx.restore();
    return;
  }
  ctx.save();
  // golge
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(sx + 1.2, sy + 1.8);
  ctx.lineTo(ex + 1.2, ey + 1.8);
  ctx.stroke();
  // govde: uca dogru incelir; ucta beyaz halka + mavi tebesir, arkada koyu ahsap
  const seg = (a: number, b: number, w1: number, w2: number, fill: string | CanvasGradient) => {
    const ax = sx - dx * a;
    const ay = sy - dy * a;
    const bx = sx - dx * b;
    const by = sy - dy * b;
    const px = -dy;
    const py = dx;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(ax + px * w1, ay + py * w1);
    ctx.lineTo(bx + px * w2, by + py * w2);
    ctx.lineTo(bx - px * w2, by - py * w2);
    ctx.lineTo(ax - px * w1, ay - py * w1);
    ctx.closePath();
    ctx.fill();
  };
  const maple = ctx.createLinearGradient(sx - dy * 1.2, sy + dx * 1.2, sx + dy * 1.2, sy - dx * 1.2);
  maple.addColorStop(0, '#9a7a4a');
  maple.addColorStop(0.5, '#f1d9a8');
  maple.addColorStop(1, '#8a6a3a');
  const dark = ctx.createLinearGradient(sx - dy * 1.6, sy + dx * 1.6, sx + dy * 1.6, sy - dx * 1.6);
  dark.addColorStop(0, '#1a0e06');
  dark.addColorStop(0.5, '#5a2e12');
  dark.addColorStop(1, '#1a0e06');
  seg(0, 1.2, 0.55, 0.58, '#3d7fd0'); // tebesir
  seg(1.2, 3.4, 0.6, 0.62, '#f5f1e6'); // halka
  seg(3.4, 95, 0.62, 0.95, maple);
  seg(95, 97, 0.95, 0.97, '#d9ae4f'); // altin bilezik
  seg(97, len, 0.97, 1.35, dark);
  ctx.restore();
}
