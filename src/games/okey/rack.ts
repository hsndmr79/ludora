// Istaka (dizme alani) yardimcilari - sadece arayuz icin; kurallari etkilemez.
import { bestMelds, pairsInfo, type OkeyValue, type Tile } from './tiles';

export const ROWS = 2;
export const COLS = 13;
export const SLOTS = ROWS * COLS;

export type Rack = (string | null)[];

/** Elde olmayan taslari cikarir, yeni gelenleri bos yerlere koyar. */
export function syncRack(rack: Rack, hand: Tile[], prefer?: number): Rack {
  const ids = new Set(hand.map((t) => t.id));
  const next = rack.map((id) => (id && ids.has(id) ? id : null));
  const placed = new Set(next.filter(Boolean) as string[]);
  for (const t of hand) {
    if (placed.has(t.id)) continue;
    let slot = -1;
    if (prefer !== undefined && next[prefer] === null) slot = prefer;
    if (slot < 0) {
      // ikinci siranin sonundan basa dogru bos yer
      for (let i = next.length - 1; i >= 0; i--) if (next[i] === null) {
        slot = i;
        break;
      }
    }
    next[slot] = t.id;
    placed.add(t.id);
  }
  return next;
}

export function layout(groups: Tile[][], rest: Tile[], cols = COLS): Rack {
  const slots = cols * ROWS;
  const rack: Rack = Array(slots).fill(null);
  let i = 0;
  const put = (tiles: Tile[]) => {
    // grup bir siraya sigmiyorsa alt siraya gec
    const row = Math.floor(i / cols);
    const col = i % cols;
    if (col + tiles.length > cols && row === 0) i = cols;
    for (const t of tiles) {
      if (i >= slots) return;
      rack[i++] = t.id;
    }
    if (i % cols !== 0) i++; // gruplar arasi bosluk
  };
  for (const g of groups) put(g);
  if (rest.length) put(rest);
  // sigmayanlar: kalan bos yerlere
  const used = new Set(rack.filter(Boolean));
  for (const t of [...groups.flat(), ...rest]) {
    if (used.has(t.id)) continue;
    const k = rack.indexOf(null);
    if (k >= 0) rack[k] = t.id;
  }
  return rack;
}

/** "Seriye diz": perleri bulup yan yana dizer, kalanlari sona koyar. */
export function arrangeRuns(hand: Tile[], okey: OkeyValue): Rack {
  const { melds, leftovers } = bestMelds(hand, okey);
  const runs = melds.filter((m) => m.kind === 'run').map((m) => m.tiles);
  const groups = melds.filter((m) => m.kind === 'group').map((m) => m.tiles);
  const rest = leftovers.slice().sort((a, b) => (a.fake ? 1 : 0) - (b.fake ? 1 : 0) || a.color - b.color || a.num - b.num);
  return layout([...runs, ...groups], rest);
}

/** "Cifte diz": esleri yan yana dizer. */
export function arrangePairs(hand: Tile[], okey: OkeyValue): Rack {
  const { groups, singles } = pairsInfo(hand, okey);
  const rack: Rack = Array(SLOTS).fill(null);
  let i = 0;
  for (const g of groups) {
    if (i % COLS === COLS - 1) i++;
    for (const t of g) rack[i++] = t.id;
    i++;
  }
  for (const t of singles.sort((a, b) => a.color - b.color || a.num - b.num)) {
    while (i < SLOTS && rack[i] !== null) i++;
    if (i < SLOTS) rack[i++] = t.id;
  }
  const used = new Set(rack.filter(Boolean));
  for (const t of hand) if (!used.has(t.id)) rack[rack.indexOf(null)] = t.id;
  return rack;
}
