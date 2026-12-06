// Carpan Rulet motoru: Avrupa ruleti (0-36, tek sifir) + her turda 1-5 "simsek sayisi" ve 50x-500x carpan.
// Ekrandan bagimsiz, saf fonksiyonlar: bahis anahtarlari, gecerlilik, simsek cekilisi, odeme hesabi.
//
// ODEME KURALI (net kazanc "N:1" demek: bahis geri verilir + bahis x N kazanc):
//   Tek sayi (duz) ....... 29:1   (klasik 35:1 yerine; simsekleri dengeler)
//   Tek sayi + SIMSEK .... M:1    (M = o sayiya cakan carpan: 50/100/200/300/400/500)
//   Ikili (split) ........ 17:1
//   Uclu (street/trio) ... 11:1
//   Dortlu (corner) ...... 8:1
//   Altili (six line) .... 5:1
//   Duzine / Kolon ....... 2:1
//   Kirmizi/Siyah, Tek/Cift, 1-18/19-36 ... 1:1
// Simsek carpani SADECE tek sayi bahsine uygulanir. 0 gelirse tum dis bahisler kaybeder.
// Ornek: 17'ye 10 cip, 17 simsek x100 ve top 17'ye dustu -> kazanc 1.000, toplam geri donen 1.010.
import type { Rng } from '../cards';

/** Avrupa carkindaki dizilis (saat yonunde, 0'dan baslayarak). */
export const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export type Color = 'red' | 'black' | 'green';
export const colorOf = (n: number): Color => (n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black');

export const MULTIPLIERS = [50, 100, 200, 300, 400, 500] as const;
/** Buyuk carpan daha nadir cikar. */
const MULT_WEIGHTS = [40, 25, 15, 10, 6, 4];
export const STRAIGHT_PAYS = 29;

export type BetKind = 'straight' | 'split' | 'street' | 'corner' | 'line' | 'dozen' | 'column' | 'even';
export interface BetSpot {
  key: string;
  kind: BetKind;
  nums: number[];
  /** net odeme orani (N:1); tek sayida simseksiz oran */
  pays: number;
}

const PAYS: Record<BetKind, number> = { straight: STRAIGHT_PAYS, split: 17, street: 11, corner: 8, line: 5, dozen: 2, column: 2, even: 1 };
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** Masadaki tum gecerli bahis yerleri (anahtar -> sayilar). */
function buildSpots(): Map<string, BetSpot> {
  const m = new Map<string, BetSpot>();
  const add = (key: string, kind: BetKind, nums: number[]) => m.set(key, { key, kind, nums: [...nums].sort((a, b) => a - b), pays: PAYS[kind] });
  for (let n = 0; n <= 36; n++) add(`n:${n}`, 'straight', [n]);
  // ikililer: yan yana (ayni satir) ve alt alta (bir sonraki satir)
  for (let n = 1; n <= 36; n++) {
    if (n % 3 !== 0) add(`s:${n}-${n + 1}`, 'split', [n, n + 1]);
    if (n + 3 <= 36) add(`s:${n}-${n + 3}`, 'split', [n, n + 3]);
  }
  for (const n of [1, 2, 3]) add(`s:0-${n}`, 'split', [0, n]);
  // ucluler: her satir + sifirli ucluler
  for (let r = 0; r < 12; r++) add(`st:${r}`, 'street', range(3 * r + 1, 3 * r + 3));
  add('st:0-1-2', 'street', [0, 1, 2]);
  add('st:0-2-3', 'street', [0, 2, 3]);
  // dortluler: n sol ust kose (n, n+1, n+3, n+4) + ilk dort (0,1,2,3)
  for (let n = 1; n <= 32; n++) if (n % 3 !== 0) add(`c:${n}`, 'corner', [n, n + 1, n + 3, n + 4]);
  add('c:0', 'corner', [0, 1, 2, 3]);
  // altililar: r ve r+1 satirlari
  for (let r = 0; r < 11; r++) add(`l:${r}`, 'line', range(3 * r + 1, 3 * r + 6));
  // dis bahisler
  for (let d = 0; d < 3; d++) add(`dz:${d + 1}`, 'dozen', range(12 * d + 1, 12 * d + 12));
  for (let c = 0; c < 3; c++) add(`col:${c + 1}`, 'column', range(1, 36).filter((n) => (n - 1) % 3 === c));
  add('red', 'even', range(1, 36).filter((n) => REDS.has(n)));
  add('black', 'even', range(1, 36).filter((n) => !REDS.has(n)));
  add('odd', 'even', range(1, 36).filter((n) => n % 2 === 1));
  add('even', 'even', range(1, 36).filter((n) => n % 2 === 0));
  add('low', 'even', range(1, 18));
  add('high', 'even', range(19, 36));
  return m;
}
export const SPOTS = buildSpots();
export const spotOf = (key: string) => SPOTS.get(key);

export type Bets = Record<string, number>;
export const totalOf = (b: Bets) => Object.values(b).reduce((a, x) => a + x, 0);

export interface Lightning {
  num: number;
  mult: number;
}

/** Bahisler kapaninca: 1-5 farkli sayi, her birine agirlikli rastgele carpan. */
export function drawLightning(rng: Rng): Lightning[] {
  const count = 1 + Math.floor(rng() * 5);
  const pool = range(0, 36);
  const out: Lightning[] = [];
  for (let i = 0; i < count; i++) {
    const j = Math.floor(rng() * pool.length);
    const num = pool.splice(j, 1)[0]!;
    let r = rng() * MULT_WEIGHTS.reduce((a, b) => a + b, 0);
    let k = 0;
    while (r >= MULT_WEIGHTS[k]!) r -= MULT_WEIGHTS[k++]!;
    out.push({ num, mult: MULTIPLIERS[k]! });
  }
  return out;
}

export const spinNumber = (rng: Rng) => Math.floor(rng() * 37);

export interface BetResult {
  key: string;
  stake: number;
  won: boolean;
  /** uygulanan net oran (N:1); simsekli tek sayida carpan */
  pays: number;
  lightning: boolean;
  /** net kazanc (kaybedende 0) */
  profit: number;
  /** oyuncuya geri donen toplam (bahis + kazanc; kaybedende 0) */
  returned: number;
}

export interface RoundResult {
  number: number;
  bets: BetResult[];
  staked: number;
  returned: number;
  /** returned - staked */
  net: number;
}

export function settle(bets: Bets, number: number, lightning: Lightning[]): RoundResult {
  const out: BetResult[] = [];
  for (const [key, stake] of Object.entries(bets)) {
    const s = SPOTS.get(key);
    if (!s || !(stake > 0)) continue;
    const won = s.nums.includes(number);
    const strike = s.kind === 'straight' ? lightning.find((l) => l.num === number) : undefined;
    const pays = won && strike ? strike.mult : s.pays;
    const profit = won ? stake * pays : 0;
    out.push({ key, stake, won, pays, lightning: !!(won && strike), profit, returned: won ? stake + profit : 0 });
  }
  const staked = out.reduce((a, b) => a + b.stake, 0);
  const returned = out.reduce((a, b) => a + b.returned, 0);
  return { number, bets: out, staked, returned, net: returned - staked };
}
