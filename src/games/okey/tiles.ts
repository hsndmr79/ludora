// Okey taslari ve per (seri / grup) cozucusu.
//
// 106 tas: 4 renk x 1..13 x 2 + 2 sahte okey.
// Gosterge tasinin bir ustu (ayni renk, sayi+1; 13'un ustu 1) OKEY'dir ve joker olarak kullanilir.
// Sahte okey, okey tasinin yerine gecer (yani okey tasinin renk/sayisini temsil eder).
//
// Perler:
// - Seri: ayni renk, ardisik en az 3 tas. 12-13-1 seklinde 13'ten sonra 1 gelebilir (1'den sonra devam edilemez).
// - Grup: ayni sayi, farkli renkler, 3 veya 4 tas.
// Cift (7 cift ile bitis): ayni renk ve sayidaki iki tas; okey her tasin esi olabilir.

import { shuffle, type Rng } from '../cards';

export type Color = 0 | 1 | 2 | 3; // kirmizi, siyah, mavi, sari
export const COLORS: Color[] = [0, 1, 2, 3];

export interface Tile {
  id: string;
  color: Color;
  num: number; // 1..13 (sahte okeyde 0)
  fake?: boolean;
}

export interface OkeyValue {
  color: Color;
  num: number;
}

export function createTiles(): Tile[] {
  const tiles: Tile[] = [];
  for (const color of COLORS) {
    for (let num = 1; num <= 13; num++) {
      tiles.push({ id: `${color}-${num}-a`, color, num });
      tiles.push({ id: `${color}-${num}-b`, color, num });
    }
  }
  tiles.push({ id: 'fake-a', color: 0, num: 0, fake: true });
  tiles.push({ id: 'fake-b', color: 0, num: 0, fake: true });
  return tiles;
}

export const shuffled = (rng: Rng) => shuffle(createTiles(), rng);

/** Gostergeden okey taşini bulur. */
export const okeyOf = (indicator: OkeyValue): OkeyValue => ({ color: indicator.color, num: indicator.num === 13 ? 1 : indicator.num + 1 });

export const isJoker = (t: Tile, okey: OkeyValue) => !t.fake && t.color === okey.color && t.num === okey.num;

/** Tasin perlerde kullanilan degeri (sahte okey = okey degeri). Joker icin null. */
export function valueOf(t: Tile, okey: OkeyValue): OkeyValue | null {
  if (isJoker(t, okey)) return null;
  if (t.fake) return { color: okey.color, num: okey.num };
  return { color: t.color, num: t.num };
}

export interface Meld {
  kind: 'run' | 'group';
  tiles: Tile[];
}

interface Norm {
  tile: Tile;
  color: Color;
  num: number;
}

/**
 * Taslarin en fazla kacinin per icinde kullanilabilecegini ve o perleri bulur.
 * (Kucuk eller icin derinlemesine arama + onbellek.)
 */
export function bestMelds(tiles: Tile[], okey: OkeyValue): { covered: number; melds: Meld[]; leftovers: Tile[] } {
  const jokers: Tile[] = [];
  const norms: Norm[] = [];
  for (const t of tiles) {
    const v = valueOf(t, okey);
    if (!v) jokers.push(t);
    else norms.push({ tile: t, color: v.color, num: v.num });
  }
  norms.sort((a, b) => a.color - b.color || a.num - b.num);

  const memo = new Map<string, number>();
  const keyOf = (list: Norm[], j: number) => list.map((n) => n.color * 16 + n.num).join(',') + '|' + j;

  // Sadece en iyi kapsami hesaplar (onbellekli)
  function score(list: Norm[], j: number): number {
    if (list.length === 0) return j >= 3 ? j : 0; // kalan jokerler kendi aralarinda per olamaz (pratikte en fazla 2)
    const k = keyOf(list, j);
    const m = memo.get(k);
    if (m !== undefined) return m;
    let best = score(list.slice(1), j); // ilk tasi kullanma
    for (const opt of optionsFor(list, j)) {
      const v = opt.used + score(opt.rest, j - opt.jokers);
      if (v > best) best = v;
      if (best === list.length + j) break;
    }
    memo.set(k, best);
    return best;
  }

  interface Opt {
    used: number;
    jokers: number;
    rest: Norm[];
    meld: { kind: 'run' | 'group'; norms: Norm[]; jokers: number };
  }

  // Listedeki ILK tasi iceren olasi perler
  function optionsFor(list: Norm[], j: number): Opt[] {
    const x = list[0];
    const opts: Opt[] = [];
    const without = (idxs: number[]) => list.filter((_, i) => !idxs.includes(i));

    // Grup: ayni sayi, farkli renk
    const sameNum: number[] = [];
    const seenColor = new Set<number>([x.color]);
    list.forEach((n, i) => {
      if (i > 0 && n.num === x.num && !seenColor.has(n.color)) {
        seenColor.add(n.color);
        sameNum.push(i);
      }
    });
    const subsets = (arr: number[]): number[][] => arr.reduce<number[][]>((acc, v) => acc.concat(acc.map((s) => [...s, v])), [[]]);
    for (const sub of subsets(sameNum)) {
      for (let size = 3; size <= 4; size++) {
        const need = size - 1 - sub.length;
        if (need < 0 || need > j) continue;
        const idxs = [0, ...sub];
        opts.push({ used: size, jokers: need, rest: without(idxs), meld: { kind: 'group', norms: idxs.map((i) => list[i]), jokers: need } });
      }
    }

    // Seri: x en kucuk normal tas; x'ten once "prefix" kadar joker olabilir (13'ten sonra 1'e izin)
    const runFrom = (start: number, wrapOne: boolean, prefix = 0) => {
      const usedIdx = [0];
      let jokersUsed = prefix;
      let len = 1 + prefix;
      const taken = new Set<number>([0]);
      let num = start;
      for (;;) {
        num++;
        let target = num;
        if (num === 14) {
          if (!wrapOne) break;
          target = 1;
        }
        if (num > 14) break;
        const i = list.findIndex((n, k) => !taken.has(k) && n.color === x.color && n.num === target);
        if (i >= 0) {
          taken.add(i);
          usedIdx.push(i);
        } else if (jokersUsed < j) {
          jokersUsed++;
        } else break;
        len++;
        if (len >= 3) {
          opts.push({
            used: len,
            jokers: jokersUsed,
            rest: without(usedIdx),
            meld: { kind: 'run', norms: usedIdx.map((k) => list[k]), jokers: jokersUsed },
          });
        }
      }
    };
    for (let prefix = 0; prefix <= Math.min(j, x.num - 1); prefix++) runFrom(x.num, true, prefix);
    // x = 1 ise seri sonundaki 1 olarak da dene (…12-13-1)
    if (x.num === 1) {
      for (let len = 3; len <= 13; len++) {
        const usedIdx = [0];
        let jokersUsed = 0;
        const taken = new Set<number>([0]);
        let ok = true;
        for (let k = 1; k < len; k++) {
          const target = 14 - k; // 13, 12, ...
          if (target < 2) {
            ok = false;
            break;
          }
          const i = list.findIndex((n, q) => !taken.has(q) && n.color === x.color && n.num === target);
          if (i >= 0) {
            taken.add(i);
            usedIdx.push(i);
          } else if (jokersUsed < j) jokersUsed++;
          else {
            ok = false;
            break;
          }
        }
        if (!ok) break;
        opts.push({ used: len, jokers: jokersUsed, rest: without(usedIdx), meld: { kind: 'run', norms: usedIdx.map((k) => list[k]), jokers: jokersUsed } });
      }
    }
    return opts;
  }

  const total = score(norms, jokers.length);

  // Perleri yeniden kur (ayni aramayi en iyi yolu izleyerek)
  const melds: Meld[] = [];
  const leftovers: Tile[] = [];
  let list = norms;
  let j = jokers.length;
  const jk = jokers.slice();
  while (list.length) {
    const target = score(list, j);
    const skip = score(list.slice(1), j);
    if (skip === target) {
      leftovers.push(list[0].tile);
      list = list.slice(1);
      continue;
    }
    let chosen: Opt | null = null;
    for (const opt of optionsFor(list, j)) {
      if (opt.used + score(opt.rest, j - opt.jokers) === target) {
        chosen = opt;
        break;
      }
    }
    if (!chosen) {
      leftovers.push(list[0].tile);
      list = list.slice(1);
      continue;
    }
    const mTiles = chosen.meld.norms.map((n) => n.tile);
    // Seride sirayi koru; jokerleri eksik yerlere koy
    if (chosen.meld.kind === 'run') {
      const ordered = orderRun(chosen.meld.norms, chosen.meld.jokers, jk);
      melds.push({ kind: 'run', tiles: ordered });
    } else {
      for (let q = 0; q < chosen.meld.jokers; q++) mTiles.push(jk.pop()!);
      melds.push({ kind: 'group', tiles: mTiles });
    }
    list = chosen.rest;
    j -= chosen.jokers;
  }
  leftovers.push(...jk);
  return { covered: total, melds, leftovers };
}

function orderRun(norms: Norm[], jokerCount: number, jk: Tile[]): Tile[] {
  // Seride 12/13 varsa 1, 14 gibi (sonda) sayilir. Sayiya gore sirala, bosluklari jokerle doldur.
  const high = norms.some((n) => n.num >= 12);
  const pos = (n: Norm) => (n.num === 1 && high ? 14 : n.num);
  const sorted = norms.slice().sort((a, b) => pos(a) - pos(b));
  const out: Tile[] = [];
  let used = 0;
  for (let i = 0; i < sorted.length; i++) {
    out.push(sorted[i].tile);
    if (i < sorted.length - 1) {
      const gap = pos(sorted[i + 1]) - pos(sorted[i]) - 1;
      for (let g = 0; g < gap && used < jokerCount; g++, used++) out.push(jk.pop()!);
    }
  }
  // Kalan jokerler: sona sigiyorsa sona, sigmiyorsa basa
  let end = pos(sorted[sorted.length - 1]);
  while (used < jokerCount) {
    if (end < 14) {
      out.push(jk.pop()!);
      end++;
    } else out.unshift(jk.pop()!);
    used++;
  }
  return out;
}

/** 7 cift ile bitis mumkun mu (14 tas)? */
export function pairsInfo(tiles: Tile[], okey: OkeyValue): { pairs: number; complete: boolean; groups: Tile[][]; singles: Tile[] } {
  let jokers: Tile[] = [];
  const by = new Map<string, Tile[]>();
  for (const t of tiles) {
    const v = valueOf(t, okey);
    if (!v) {
      jokers.push(t);
      continue;
    }
    const k = `${v.color}-${v.num}`;
    by.set(k, [...(by.get(k) ?? []), t]);
  }
  const groups: Tile[][] = [];
  const singles: Tile[] = [];
  for (const list of by.values()) {
    for (let i = 0; i + 1 < list.length; i += 2) groups.push([list[i], list[i + 1]]);
    if (list.length % 2) singles.push(list[list.length - 1]);
  }
  const rest: Tile[] = [];
  for (const s of singles) {
    if (jokers.length) {
      groups.push([s, jokers[0]]);
      jokers = jokers.slice(1);
    } else rest.push(s);
  }
  if (jokers.length >= 2) {
    groups.push([jokers[0], jokers[1]]);
    jokers = jokers.slice(2);
  }
  rest.push(...jokers);
  return { pairs: groups.length, complete: tiles.length === 14 && groups.length === 7, groups, singles: rest };
}

/** 14 tasli el bitmis mi? (perlerle ya da 7 ciftle) */
export function handComplete(tiles: Tile[], okey: OkeyValue): 'melds' | 'pairs' | null {
  if (tiles.length !== 14) return null;
  if (pairsInfo(tiles, okey).complete) return 'pairs';
  if (bestMelds(tiles, okey).covered === 14) return 'melds';
  return null;
}
