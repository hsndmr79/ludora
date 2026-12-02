// 101 icin per cozucu: taslardan en YUKSEK PUANLI per dizilimini bulur (12-13-1 yok).
import { isJoker, valueOf, type Color, type OkeyValue, type Tile } from '../okey/tiles';
import { validateMeld } from './melds';

interface Norm {
  tile: Tile;
  color: Color;
  num: number;
}

export interface PointResult {
  points: number;
  melds: Tile[][]; // her per sirali (okey dogru yerde)
  used: number;
}

export function bestPointMelds(tiles: Tile[], okey: OkeyValue): PointResult {
  const jokers = tiles.filter((t) => isJoker(t, okey));
  const norms: Norm[] = tiles
    .filter((t) => !isJoker(t, okey))
    .map((t) => {
      const v = valueOf(t, okey)!;
      return { tile: t, color: v.color, num: v.num };
    })
    .sort((a, b) => a.color - b.color || a.num - b.num);

  const memo = new Map<string, number>();
  const key = (list: Norm[], j: number) => list.map((n) => n.color * 16 + n.num).join(',') + '|' + j;

  interface Opt {
    points: number;
    jokers: number;
    rest: Norm[];
    // per: sirali; null = joker yeri
    order: (Norm | null)[];
  }

  function options(list: Norm[], j: number): Opt[] {
    const x = list[0];
    const out: Opt[] = [];
    const without = (idxs: number[]) => list.filter((_, i) => !idxs.includes(i));
    // Grup
    const same: number[] = [];
    const seen = new Set<number>([x.color]);
    list.forEach((n, i) => {
      if (i > 0 && n.num === x.num && !seen.has(n.color)) {
        seen.add(n.color);
        same.push(i);
      }
    });
    const subsets = same.reduce<number[][]>((acc, v) => acc.concat(acc.map((s) => [...s, v])), [[]]);
    for (const sub of subsets) {
      for (let size = 3; size <= 4; size++) {
        const need = size - 1 - sub.length;
        if (need < 0 || need > j) continue;
        const idxs = [0, ...sub];
        out.push({
          points: x.num * size,
          jokers: need,
          rest: without(idxs),
          order: [...idxs.map((i) => list[i]), ...Array(need).fill(null)],
        });
      }
    }
    // Seri: x en kucuk normal tas; once en fazla j joker olabilir; 13'te biter
    for (let pre = 0; pre <= Math.min(j, x.num - 1); pre++) {
      const order: (Norm | null)[] = Array(pre).fill(null);
      order.push(x);
      const taken = new Set<number>([0]);
      let usedJ = pre;
      let pts = 0;
      for (let k = 1; k <= pre; k++) pts += x.num - k;
      pts += x.num;
      // Sadece onceki jokerlerle tamamlanan seri (ornek: okey-okey-13)
      if (order.length >= 3) out.push({ points: pts, jokers: usedJ, rest: without([...taken]), order: order.slice() });
      for (let num = x.num + 1; num <= 13; num++) {
        const i = list.findIndex((n, q) => !taken.has(q) && n.color === x.color && n.num === num);
        if (i >= 0) {
          taken.add(i);
          order.push(list[i]);
        } else if (usedJ < j) {
          usedJ++;
          order.push(null);
        } else break;
        pts += num;
        if (order.length >= 3) out.push({ points: pts, jokers: usedJ, rest: without([...taken]), order: order.slice() });
      }
    }
    return out;
  }

  function best(list: Norm[], j: number): number {
    if (!list.length) return 0;
    const k = key(list, j);
    const m = memo.get(k);
    if (m !== undefined) return m;
    let b = best(list.slice(1), j);
    for (const o of options(list, j)) {
      const v = o.points + best(o.rest, j - o.jokers);
      if (v > b) b = v;
    }
    memo.set(k, b);
    return b;
  }

  const total = best(norms, jokers.length);
  // Perleri geri kur
  const melds: Tile[][] = [];
  let list = norms;
  let j = jokers.length;
  const jk = jokers.slice();
  let used = 0;
  while (list.length) {
    const target = best(list, j);
    if (best(list.slice(1), j) === target) {
      list = list.slice(1);
      continue;
    }
    const o = options(list, j).find((x) => x.points + best(x.rest, j - x.jokers) === target);
    if (!o) {
      list = list.slice(1);
      continue;
    }
    const meld = o.order.map((n) => (n ? n.tile : jk.pop()!));
    if (validateMeld(meld, okey)) {
      melds.push(meld);
      used += meld.length;
    }
    list = o.rest;
    j -= o.jokers;
  }
  return { points: total, melds, used };
}
