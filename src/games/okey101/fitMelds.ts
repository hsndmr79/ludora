// Yerdeki perlerin tas boyu: hepsi kaydirmadan panoya sigsin diye en buyuk uygun genislik secilir.
// Sayilar okey101.css'teki "101 duzeni" bolumuyle ayni olmali.

/** Per kutusunun tas disindaki payi: ic bosluk + renk cizgisi. */
const MELD_X = 11;
const MELD_Y = 6;
const GAP_X = 6;
const GAP_Y = 4;
/** Pano ic boslugu + cercevesi (iki yan toplami). */
const PAD = 13;
/** Gosterge + deste sutunu ve iki yanindaki bosluk. */
export const MID_COL = 58;
const RATIO = 1 / 0.7;
const MIN = 10;

export interface MeldFit {
  /** Tas genisligi (px). */
  tile: number;
  /** Cift panosunun genisligi (px). */
  pairWidth: number;
}

/** Perler sirayla satirlara dizilince kac satir tutar (sigmayan per varsa Infinity). */
function rowsNeeded(lengths: number[], tile: number, width: number): number {
  let rows = 0;
  let x = Infinity;
  for (const n of lengths) {
    const w = n * tile + (n - 1) + MELD_X;
    if (w > width) return Infinity;
    if (x + GAP_X + w > width) {
      rows++;
      x = w;
    } else x += GAP_X + w;
  }
  return rows;
}

export function fitMelds(width: number, height: number, melds: number[], pairs: number): MeldFit {
  const max = Math.max(MIN, Math.min(38, Math.floor(height * 0.155)));
  const at = (tile: number) => {
    const rows = Math.max(1, Math.floor((height - PAD + GAP_Y) / (tile * RATIO + MELD_Y + GAP_Y)));
    const cols = Math.max(1, Math.ceil(pairs / rows));
    const pairWidth = Math.ceil(cols * (2 * tile + 1 + MELD_X) + (cols - 1) * GAP_X + PAD);
    return { rows, pairWidth };
  };
  for (let tile = max; tile > MIN; tile -= 0.5) {
    const { rows, pairWidth } = at(tile);
    if (rowsNeeded(melds, tile, width - MID_COL - pairWidth - PAD) <= rows) return { tile, pairWidth };
  }
  return { tile: MIN, pairWidth: at(MIN).pairWidth };
}
