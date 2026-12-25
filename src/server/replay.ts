// Mac tekrari: her hamlede masanin yalnizca degisen kismi saklanir; izlerken farklar sirayla uygulanir.
// Ayni kod sunucuda (kayit) ve tarayicida (oynatma) calisir.

/** [0, deger]: tamamen yeni deger. [1, degisenler, silinenler?]: nesne. [2, degisenler, uzunluk]: dizi. */
export type Delta = [0, unknown] | [1, Record<string, Delta>, string[]?] | [2, Record<string, Delta>, number];

/** Oyuncunun izleyecegi kayit: p = acik masa, h = kendi eli. Degismeyen kisim yazilmaz. */
export interface ReplayFrame {
  p?: Delta;
  h?: Delta;
}
/** Sunucudaki kayit: h = koltuk numarasina gore eller. */
export interface StoredFrame {
  p?: Delta;
  h?: Record<string, Delta>;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const size = (v: unknown) => JSON.stringify(v)?.length ?? 0;
/** JSON'da undefined yoktur: kayit ile ekran ayni kalsin diye null sayilir. */
const val = (v: unknown) => (v === undefined ? null : v);

/** a'dan b'ye fark; ayniysa undefined. whole: farki degil tamami yazilacak ust duzey alanlar. */
export function diff(a: unknown, b: unknown, whole: string[] = []): Delta | undefined {
  if (a === b) return undefined;
  if (Array.isArray(a) && Array.isArray(b)) {
    const ch: Record<string, Delta> = {};
    let n = a.length === b.length ? 0 : 1;
    b.forEach((v, i) => {
      const d: Delta | undefined = i < a.length ? diff(a[i], v) : [0, val(v)];
      if (d) (ch[i] = d), n++;
    });
    if (!n) return undefined;
    const patch: Delta = [2, ch, b.length];
    return size(patch) < size(b) ? patch : [0, b];
  }
  if (isObj(a) && isObj(b)) {
    const ch: Record<string, Delta> = {};
    const gone = Object.keys(a).filter((k) => a[k] !== undefined && b[k] === undefined);
    for (const [k, v] of Object.entries(b)) {
      if (v === undefined) continue;
      const d: Delta | undefined = whole.includes(k) || a[k] === undefined ? [0, v] : diff(a[k], v);
      if (d) ch[k] = d;
    }
    if (!gone.length && !Object.keys(ch).length) return undefined;
    return gone.length ? [1, ch, gone] : [1, ch];
  }
  return [0, val(b)];
}

/** Farki uygular; degismeyen parcalar ayni nesne olarak kalir (bellek icin). */
export function patch(a: unknown, d: Delta | undefined): unknown {
  if (!d) return a;
  if (d[0] === 0) return d[1];
  if (d[0] === 2) {
    const out = (a as unknown[]).slice(0, d[2]);
    for (const [i, x] of Object.entries(d[1])) out[Number(i)] = patch(out[Number(i)], x);
    return out;
  }
  const out = { ...(a as Record<string, unknown>) };
  for (const k of d[2] ?? []) delete out[k];
  for (const [k, x] of Object.entries(d[1])) out[k] = patch(out[k], x);
  return out;
}

interface Views {
  publicView(state: any, prev: any): unknown;
  privateView(state: any, seat: number): unknown;
}

/** Bir hamlenin kaydi. seats: eli saklanacak (gercek oyuncu oturan) koltuklar. */
export function makeFrame(adapter: Views, prev: unknown, state: unknown, seats: number[]): StoredFrame {
  const pub = adapter.publicView(state, prev);
  const hands = seats.map((s) => [s, adapter.privateView(state, s)] as const);
  if (!prev) return { p: [0, pub], h: Object.fromEntries(hands.map(([s, v]) => [s, [0, val(v)] as Delta])) };
  // lastEvent bir onceki hamleye gore degisir (kapali kartlar): her seferinde tam yazilir
  const p = diff(adapter.publicView(prev, null), pub, ['lastEvent']);
  const h: Record<string, Delta> = {};
  for (const [s, v] of hands) {
    const d = diff(adapter.privateView(prev, s), v);
    if (d) h[s] = d;
  }
  return { ...(p ? { p } : {}), ...(Object.keys(h).length ? { h } : {}) };
}

/** Oyuncuya yalnizca kendi eli gonderilir. */
export const framesFor = (frames: StoredFrame[], seat: number): ReplayFrame[] => frames.map((f) => ({ ...(f.p ? { p: f.p } : {}), ...(f.h?.[seat] ? { h: f.h[seat] } : {}) }));

export interface ReplayStep {
  pub: any;
  hand: any;
}
/** Kayittan masanin her andaki halini kurar. */
export function buildSteps(frames: ReplayFrame[]): ReplayStep[] {
  let pub: unknown = null;
  let hand: unknown = null;
  return frames.map((f) => {
    pub = patch(pub, f.p);
    hand = patch(hand, f.h);
    return { pub, hand };
  });
}

/** Bir sonraki adima gecmeden once beklenecek sure (ms, normal hizda). */
export function stepDelay(game: string, step: ReplayStep, prev: ReplayStep | null): number {
  const p = step.pub ?? {};
  // Bilardo ve rulet: atis / cark canlandirmasi bitsin
  if (game === 'bilardo') return (p.shot?.ms ?? 0) + 1200;
  if (game === 'rulet') return p.last && p.last.round !== prev?.pub?.last?.round ? 9000 : 500;
  if (p.phase === 'handOver' || p.phase === 'gameOver' || p.phase === 'matchOver') return 4000;
  return 1100;
}
/** Kendi canlandirmasi olan oyunlarda hiz degismez. */
export const hasSpeed = (game: string) => game !== 'bilardo' && game !== 'rulet';
