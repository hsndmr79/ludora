// Satranc kural motoru (dis kutuphane yok). Degisebilir Position: make/unmake ile hizli (yapay zeka ve perft icin);
// Game sinifi ustunde: SAN notasyonu, tekrar sayaci, oyun sonu durumu, geri alma, PGN.
//
// Kare numarasi: sq = sira*8 + sutun; sira 0 = 1. yatay (beyazin tarafi), sutun 0 = a.
// Tas kodu: 0 bos; beyaz P1 N2 B3 R4 Q5 K6; siyah ayni sayilarin eksisi.

export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
export type Side = 1 | -1; // 1 beyaz, -1 siyah

export const FLAG_DOUBLE = 1, FLAG_EP = 2, FLAG_CASTLE = 4;
export interface Move {
  from: number;
  to: number;
  /** hareket eden tas (isaretli) */
  piece: number;
  /** alinan tas (isaretli; gecerken almada piyon) */
  captured: number;
  /** terfi edilen tas turu (N/B/R/Q) ya da 0 */
  promo: number;
  flags: number;
}

const CW_K = 1, CW_Q = 2, CB_K = 4, CB_Q = 8;
const fileOf = (s: number) => s & 7;
const rankOf = (s: number) => s >> 3;
export const sqName = (s: number) => 'abcdefgh'[fileOf(s)]! + (rankOf(s) + 1);
export const sqOf = (n: string) => (n.charCodeAt(1) - 49) * 8 + (n.charCodeAt(0) - 97);

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const;
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const LETTER: Record<number, string> = { [P]: 'p', [N]: 'n', [B]: 'b', [R]: 'r', [Q]: 'q', [K]: 'k' };
const FROM_LETTER: Record<string, number> = { p: P, n: N, b: B, r: R, q: Q, k: K };

/** Kare -> o karedeki rok hakkini bozan maske (sah ya da kale hareket eder / kale alinir). */
const CASTLE_MASK = new Uint8Array(64).fill(15);
CASTLE_MASK[4] = 15 & ~(CW_K | CW_Q);
CASTLE_MASK[0] = 15 & ~CW_Q;
CASTLE_MASK[7] = 15 & ~CW_K;
CASTLE_MASK[60] = 15 & ~(CB_K | CB_Q);
CASTLE_MASK[56] = 15 & ~CB_Q;
CASTLE_MASK[63] = 15 & ~CB_K;

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

interface Undo {
  move: Move;
  castle: number;
  ep: number;
  half: number;
}

export class Position {
  board = new Int8Array(64);
  turn: Side = 1;
  castle = 0;
  ep = -1;
  half = 0;
  full = 1;
  kings: [number, number] = [4, 60]; // [beyaz, siyah]
  private stack: Undo[] = [];

  static fromFEN(fen: string): Position {
    const p = new Position();
    const [placement, turn, castle, ep, half, full] = fen.trim().split(/\s+/);
    const rows = placement!.split('/');
    if (rows.length !== 8) throw new Error('FEN');
    rows.forEach((row, i) => {
      const r = 7 - i;
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) f += +ch;
        else {
          const t = FROM_LETTER[ch.toLowerCase()];
          if (!t) throw new Error('FEN');
          const v = ch === ch.toUpperCase() ? t : -t;
          p.board[r * 8 + f] = v;
          if (t === K) p.kings[v > 0 ? 0 : 1] = r * 8 + f;
          f++;
        }
      }
    });
    p.turn = turn === 'b' ? -1 : 1;
    p.castle = (castle?.includes('K') ? CW_K : 0) | (castle?.includes('Q') ? CW_Q : 0) | (castle?.includes('k') ? CB_K : 0) | (castle?.includes('q') ? CB_Q : 0);
    p.ep = ep && ep !== '-' ? sqOf(ep) : -1;
    p.half = half ? +half : 0;
    p.full = full ? +full : 1;
    return p;
  }

  static start() {
    return Position.fromFEN(START_FEN);
  }

  clone(): Position {
    const p = new Position();
    p.board.set(this.board);
    p.turn = this.turn;
    p.castle = this.castle;
    p.ep = this.ep;
    p.half = this.half;
    p.full = this.full;
    p.kings = [...this.kings] as [number, number];
    return p;
  }

  placement(): string {
    const rows: string[] = [];
    for (let r = 7; r >= 0; r--) {
      let s = '';
      let e = 0;
      for (let f = 0; f < 8; f++) {
        const v = this.board[r * 8 + f]!;
        if (!v) e++;
        else {
          if (e) s += e;
          e = 0;
          const l = LETTER[Math.abs(v)]!;
          s += v > 0 ? l.toUpperCase() : l;
        }
      }
      if (e) s += e;
      rows.push(s);
    }
    return rows.join('/');
  }

  castleStr() {
    const c = this.castle;
    return (c & CW_K ? 'K' : '') + (c & CW_Q ? 'Q' : '') + (c & CB_K ? 'k' : '') + (c & CB_Q ? 'q' : '') || '-';
  }

  fen(): string {
    return `${this.placement()} ${this.turn === 1 ? 'w' : 'b'} ${this.castleStr()} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
  }

  /** Tekrar karsilastirmasi icin anahtar: tahta + sira + rok + (gercekten alinabiliyorsa) gecerken alma karesi. */
  key(): string {
    let ep = '-';
    if (this.ep >= 0) {
      const from = this.ep - 8 * this.turn;
      for (const df of [-1, 1]) {
        const f = fileOf(from) + df;
        if (f < 0 || f > 7) continue;
        if (this.board[from - fileOf(from) + f] === P * this.turn) ep = sqName(this.ep);
      }
    }
    return `${this.placement()} ${this.turn} ${this.castleStr()} ${ep}`;
  }

  /** `sq` karesi `by` tarafindan tehdit ediliyor mu? */
  attacked(sq: number, by: Side): boolean {
    const b = this.board;
    const r = rankOf(sq), f = fileOf(sq);
    // piyon: beyaz piyon asagidan (r-1) saldirir
    const pr = r - by;
    if (pr >= 0 && pr < 8) {
      if (f > 0 && b[pr * 8 + f - 1] === P * by) return true;
      if (f < 7 && b[pr * 8 + f + 1] === P * by) return true;
    }
    for (const [dr, df] of KNIGHT) {
      const rr = r + dr, ff = f + df;
      if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && b[rr * 8 + ff] === N * by) return true;
    }
    for (const [dr, df] of KING) {
      const rr = r + dr, ff = f + df;
      if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && b[rr * 8 + ff] === K * by) return true;
    }
    for (const [dr, df] of DIAG) {
      let rr = r + dr, ff = f + df;
      while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
        const v = b[rr * 8 + ff]!;
        if (v) {
          if (v === B * by || v === Q * by) return true;
          break;
        }
        rr += dr;
        ff += df;
      }
    }
    for (const [dr, df] of ORTHO) {
      let rr = r + dr, ff = f + df;
      while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
        const v = b[rr * 8 + ff]!;
        if (v) {
          if (v === R * by || v === Q * by) return true;
          break;
        }
        rr += dr;
        ff += df;
      }
    }
    return false;
  }

  inCheck(side: Side = this.turn): boolean {
    return this.attacked(this.kings[side === 1 ? 0 : 1], -side as Side);
  }

  /** Sahin tehdit altinda birakilip birakilmadigina bakmadan hamleler. */
  pseudo(capturesOnly = false): Move[] {
    const out: Move[] = [];
    const b = this.board;
    const us = this.turn;
    const add = (from: number, to: number, flags = 0, captured = b[to]!, promo = 0) => out.push({ from, to, piece: b[from]!, captured, promo, flags });
    for (let s = 0; s < 64; s++) {
      const v = b[s]!;
      if (!v || Math.sign(v) !== us) continue;
      const t = Math.abs(v);
      const r = rankOf(s), f = fileOf(s);
      if (t === P) {
        const dir = us * 8;
        const last = us === 1 ? 7 : 0;
        const startR = us === 1 ? 1 : 6;
        const promoAdd = (to: number, cap: number, flags = 0) => {
          if (rankOf(to) === last) for (const pr of [Q, R, B, N]) add(s, to, flags, cap, pr);
          else add(s, to, flags, cap);
        };
        const one = s + dir;
        if (!capturesOnly || rankOf(one) === last) {
          if (one >= 0 && one < 64 && !b[one]) {
            promoAdd(one, 0);
            const two = one + dir;
            if (!capturesOnly && r === startR && !b[two]) add(s, two, FLAG_DOUBLE, 0);
          }
        }
        for (const df of [-1, 1]) {
          const ff = f + df;
          if (ff < 0 || ff > 7) continue;
          const to = one + df;
          const tv = b[to]!;
          if (tv && Math.sign(tv) === -us) promoAdd(to, tv);
          else if (to === this.ep) add(s, to, FLAG_EP, -us * P);
        }
        continue;
      }
      if (t === N || t === K) {
        for (const [dr, df] of t === N ? KNIGHT : KING) {
          const rr = r + dr, ff = f + df;
          if (rr < 0 || rr > 7 || ff < 0 || ff > 7) continue;
          const to = rr * 8 + ff;
          const tv = b[to]!;
          if (tv && Math.sign(tv) === us) continue;
          if (capturesOnly && !tv) continue;
          add(s, to);
        }
        if (t === K && !capturesOnly) this.castles(s, add);
        continue;
      }
      const dirs = t === B ? DIAG : t === R ? ORTHO : [...DIAG, ...ORTHO];
      for (const [dr, df] of dirs) {
        let rr = r + dr, ff = f + df;
        while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
          const to = rr * 8 + ff;
          const tv = b[to]!;
          if (tv) {
            if (Math.sign(tv) !== us) add(s, to);
            break;
          }
          if (!capturesOnly) add(s, to);
          rr += dr;
          ff += df;
        }
      }
    }
    return out;
  }

  private castles(s: number, add: (from: number, to: number, flags?: number, captured?: number) => void) {
    const b = this.board;
    const us = this.turn;
    const them = -us as Side;
    const home = us === 1 ? 4 : 60;
    if (s !== home) return;
    const kRight = us === 1 ? CW_K : CB_K;
    const qRight = us === 1 ? CW_Q : CB_Q;
    if (!(this.castle & (kRight | qRight)) || this.attacked(s, them)) return;
    if (this.castle & kRight && !b[s + 1] && !b[s + 2] && b[s + 3] === R * us && !this.attacked(s + 1, them) && !this.attacked(s + 2, them)) add(s, s + 2, FLAG_CASTLE, 0);
    if (this.castle & qRight && !b[s - 1] && !b[s - 2] && !b[s - 3] && b[s - 4] === R * us && !this.attacked(s - 1, them) && !this.attacked(s - 2, them)) add(s, s - 2, FLAG_CASTLE, 0);
  }

  make(m: Move) {
    const b = this.board;
    this.stack.push({ move: m, castle: this.castle, ep: this.ep, half: this.half });
    const us = this.turn;
    b[m.to] = m.promo ? m.promo * us : m.piece;
    b[m.from] = 0;
    if (m.flags & FLAG_EP) b[m.to - 8 * us] = 0;
    if (m.flags & FLAG_CASTLE) {
      if (m.to > m.from) {
        b[m.from + 1] = b[m.from + 3]!;
        b[m.from + 3] = 0;
      } else {
        b[m.from - 1] = b[m.from - 4]!;
        b[m.from - 4] = 0;
      }
    }
    if (Math.abs(m.piece) === K) this.kings[us === 1 ? 0 : 1] = m.to;
    this.castle &= CASTLE_MASK[m.from]! & CASTLE_MASK[m.to]!;
    this.ep = m.flags & FLAG_DOUBLE ? m.from + 8 * us : -1;
    this.half = Math.abs(m.piece) === P || m.captured ? 0 : this.half + 1;
    if (us === -1) this.full++;
    this.turn = -us as Side;
  }

  unmake() {
    const u = this.stack.pop();
    if (!u) return;
    const m = u.move;
    const b = this.board;
    this.turn = -this.turn as Side;
    const us = this.turn;
    if (us === -1) this.full--;
    b[m.from] = m.piece;
    b[m.to] = m.flags & FLAG_EP ? 0 : m.captured;
    if (m.flags & FLAG_EP) b[m.to - 8 * us] = m.captured;
    if (m.flags & FLAG_CASTLE) {
      if (m.to > m.from) {
        b[m.from + 3] = b[m.from + 1]!;
        b[m.from + 1] = 0;
      } else {
        b[m.from - 4] = b[m.from - 1]!;
        b[m.from - 1] = 0;
      }
    }
    if (Math.abs(m.piece) === K) this.kings[us === 1 ? 0 : 1] = m.from;
    this.castle = u.castle;
    this.ep = u.ep;
    this.half = u.half;
  }

  /** Kurallara uygun hamleler (sahi tehditte birakanlar elenir). */
  moves(): Move[] {
    const us = this.turn;
    return this.pseudo().filter((m) => {
      this.make(m);
      const ok = !this.inCheck(us);
      this.unmake();
      return ok;
    });
  }

  /** Yalnizca tas yetersizligi (iki taraf da mat edemez). */
  insufficient(): boolean {
    const minors: { t: number; color: number }[] = [];
    for (let s = 0; s < 64; s++) {
      const t = Math.abs(this.board[s]!);
      if (!t || t === K) continue;
      if (t === P || t === R || t === Q) return false;
      minors.push({ t, color: (rankOf(s) + fileOf(s)) & 1 });
    }
    if (minors.length <= 1) return true; // K-K, K+B-K, K+N-K
    // sadece filler ve hepsi ayni renk karede
    return minors.every((m) => m.t === B) && minors.every((m) => m.color === minors[0]!.color);
  }
}

export const uciOf = (m: Move) => sqName(m.from) + sqName(m.to) + (m.promo ? LETTER[m.promo]! : '');

/** Kisa cebirsel notasyon (SAN): Nf3, exd5, O-O, e8=Q+, Qxf7# */
export function sanOf(pos: Position, m: Move, legal = pos.moves()): string {
  let s: string;
  const t = Math.abs(m.piece);
  if (m.flags & FLAG_CASTLE) s = m.to > m.from ? 'O-O' : 'O-O-O';
  else {
    const cap = m.captured !== 0;
    if (t === P) s = (cap ? 'abcdefgh'[fileOf(m.from)] + 'x' : '') + sqName(m.to) + (m.promo ? '=' + LETTER[m.promo]!.toUpperCase() : '');
    else {
      const rivals = legal.filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      let dis = '';
      if (rivals.length) {
        const sameFile = rivals.some((o) => fileOf(o.from) === fileOf(m.from));
        const sameRank = rivals.some((o) => rankOf(o.from) === rankOf(m.from));
        if (!sameFile) dis = 'abcdefgh'[fileOf(m.from)]!;
        else if (!sameRank) dis = String(rankOf(m.from) + 1);
        else dis = sqName(m.from);
      }
      s = LETTER[t]!.toUpperCase() + dis + (cap ? 'x' : '') + sqName(m.to);
    }
  }
  pos.make(m);
  if (pos.inCheck()) s += pos.moves().length === 0 ? '#' : '+';
  pos.unmake();
  return s;
}

export type Result =
  | { over: false; check: boolean }
  | { over: true; winner: Side | 0; reason: 'checkmate' | 'stalemate' | 'insufficient' | 'fifty' | 'threefold' | 'resign' };

export interface Played {
  move: Move;
  san: string;
  uci: string;
}

/** Bir oyunun tamami: pozisyon + oynanan hamleler + tekrar sayaci. */
export class Game {
  pos: Position;
  readonly startFen: string;
  played: Played[] = [];
  private keys: string[] = [];
  resigned: Side | 0 = 0;

  constructor(fen = START_FEN) {
    this.startFen = fen;
    this.pos = Position.fromFEN(fen);
    this.keys.push(this.pos.key());
  }

  legal(): Move[] {
    return this.status().over ? [] : this.pos.moves();
  }

  /** uci (e2e4, e7e8q) ile hamle; gecersizse null. */
  play(uci: string): Played | null {
    if (this.status().over) return null;
    const legal = this.pos.moves();
    const m = legal.find((x) => uciOf(x) === uci);
    if (!m) return null;
    const san = sanOf(this.pos, m, legal);
    this.pos.make(m);
    this.keys.push(this.pos.key());
    const p = { move: m, san, uci };
    this.played.push(p);
    return p;
  }

  undo(): Played | null {
    const p = this.played.pop();
    if (!p) return null;
    this.pos.unmake();
    this.keys.pop();
    this.resigned = 0;
    return p;
  }

  resign(side: Side) {
    this.resigned = side;
  }

  status(): Result {
    if (this.resigned) return { over: true, winner: -this.resigned as Side, reason: 'resign' };
    const pos = this.pos;
    const legal = pos.moves();
    const check = pos.inCheck();
    if (legal.length === 0) return check ? { over: true, winner: -pos.turn as Side, reason: 'checkmate' } : { over: true, winner: 0, reason: 'stalemate' };
    if (pos.insufficient()) return { over: true, winner: 0, reason: 'insufficient' };
    if (pos.half >= 100) return { over: true, winner: 0, reason: 'fifty' };
    const k = this.keys[this.keys.length - 1]!;
    if (this.keys.filter((x) => x === k).length >= 3) return { over: true, winner: 0, reason: 'threefold' };
    return { over: false, check };
  }

  /** Alinan taslar: [beyazin aldiklari (siyah taslar), siyahin aldiklari]. */
  captured(): [number[], number[]] {
    const w: number[] = [];
    const b: number[] = [];
    for (const p of this.played) if (p.move.captured) (p.move.captured < 0 ? w : b).push(Math.abs(p.move.captured));
    return [w, b];
  }

  pgn(tags: Record<string, string> = {}): string {
    const st = this.status();
    const res = !st.over ? '*' : st.winner === 1 ? '1-0' : st.winner === -1 ? '0-1' : '1/2-1/2';
    const head = Object.entries({ Event: 'Ludora', Site: 'Ludora', ...tags, Result: res, ...(this.startFen !== START_FEN ? { SetUp: '1', FEN: this.startFen } : {}) })
      .map(([k, v]) => `[${k} "${v}"]`)
      .join('\n');
    const first = Position.fromFEN(this.startFen);
    let num = first.full;
    let side = first.turn;
    const parts: string[] = [];
    this.played.forEach((p, i) => {
      if (side === 1) parts.push(`${num}.`);
      else if (i === 0) parts.push(`${num}...`);
      parts.push(p.san);
      if (side === -1) num++;
      side = -side as Side;
    });
    return `${head}\n\n${[...parts, res].join(' ')}\n`;
  }
}

/** Perft: hamle uretiminin dogrulugu icin (bilinen sayilarla karsilastirilir). */
export function perft(pos: Position, depth: number): number {
  if (depth === 0) return 1;
  const ms = pos.moves();
  if (depth === 1) return ms.length;
  let n = 0;
  for (const m of ms) {
    pos.make(m);
    n += perft(pos, depth - 1);
    pos.unmake();
  }
  return n;
}
