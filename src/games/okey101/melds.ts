// 101 Okey: masaya acilan perlerin dogrulanmasi ve degeri.
// Oyuncu perin taslarini SIRAYLA dizer; okey (joker) bulundugu siradaki degeri alir.
//
// Seri: ayni renk, ardisik >= 3 tas. 101'de 1 sadece en kucuk tastir: 12-13-1 GECERSIZ (pagat.com, okey.gg).
// Grup: ayni sayi, farkli renkler, 3 veya 4 tas.
// Deger: perdeki taslarin (okeyin temsil ettigi dahil) sayilarinin toplami.

import { isJoker, valueOf, type Color, type OkeyValue, type Tile } from '../okey/tiles';

export interface ValidMeld {
  kind: 'run' | 'group';
  /** Her tasin temsil ettigi deger (joker dahil). */
  values: { color: Color; num: number }[];
  points: number;
}

export function validateMeld(tiles: Tile[], okey: OkeyValue): ValidMeld | null {
  if (tiles.length < 3) return null;
  return validateRun(tiles, okey) ?? validateGroup(tiles, okey);
}

function validateRun(tiles: Tile[], okey: OkeyValue): ValidMeld | null {
  const vals = tiles.map((t) => valueOf(t, okey));
  const firstIdx = vals.findIndex((v) => v !== null);
  if (firstIdx < 0) return null; // hepsi joker
  const color = vals[firstIdx]!.color;
  // Baslangic: ilk normal tasin sayisi - sirasi.
  const candidates = new Set<number>();
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i];
    if (!v) continue;
    candidates.add(v.num - i);
  }
  for (const start of candidates) {
    if (start < 1 || start + tiles.length - 1 > 13) continue;
    let ok = true;
    const values: { color: Color; num: number }[] = [];
    for (let i = 0; i < vals.length && ok; i++) {
      const num = start + i;
      const v = vals[i];
      if (v && (v.color !== color || v.num !== num)) ok = false;
      values.push({ color, num });
    }
    if (ok) return { kind: 'run', values, points: values.reduce((s, v) => s + v.num, 0) };
  }
  return null;
}

function validateGroup(tiles: Tile[], okey: OkeyValue): ValidMeld | null {
  if (tiles.length > 4) return null;
  const vals = tiles.map((t) => valueOf(t, okey));
  const normals = vals.filter((v): v is OkeyValue => v !== null);
  if (normals.length === 0) return null;
  const num = normals[0].num;
  if (normals.some((v) => v.num !== num)) return null;
  const colors = new Set(normals.map((v) => v.color));
  if (colors.size !== normals.length) return null;
  const free = ([0, 1, 2, 3] as Color[]).filter((c) => !colors.has(c));
  let k = 0;
  const values = vals.map((v) => v ?? { color: free[k++], num });
  return { kind: 'group', values, points: num * tiles.length };
}

/** Cift: ayni renk ve sayidaki iki tas (okey her tasin esi olabilir). */
export function isPair(a: Tile, b: Tile, okey: OkeyValue): boolean {
  const va = valueOf(a, okey);
  const vb = valueOf(b, okey);
  if (!va || !vb) return true;
  return va.color === vb.color && va.num === vb.num;
}

/** Bu tas, masadaki bu perin basina ya da sonuna (ya da gruba) islenebilir mi? */
export function canAttach(meld: Tile[], tile: Tile, okey: OkeyValue): 'start' | 'end' | null {
  if (validateMeld([...meld, tile], okey)) return 'end';
  if (validateMeld([tile, ...meld], okey)) return 'start';
  return null;
}

/** El sonu cezasi icin tas degeri (okey elde kalirsa 101). */
export const penaltyValue = (t: Tile, okey: OkeyValue) => (isJoker(t, okey) ? 101 : t.fake ? okey.num : t.num);
