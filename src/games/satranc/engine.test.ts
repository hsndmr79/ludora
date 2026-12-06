import { describe, expect, it } from 'vitest';
import { Game, perft, Position } from './engine';

const play = (g: Game, moves: string) => {
  for (const m of moves.split(' ').filter(Boolean)) if (!g.play(m)) throw new Error(`gecersiz: ${m}`);
  return g;
};

describe('Satranc: hamle uretimi (perft)', () => {
  it('baslangic', () => {
    const p = Position.start();
    expect(perft(p, 1)).toBe(20);
    expect(perft(p, 2)).toBe(400);
    expect(perft(p, 3)).toBe(8902);
    expect(perft(p, 4)).toBe(197281);
  });
  it('kiwipete (rok, gecerken alma, terfi karisik)', () => {
    const p = Position.fromFEN('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
    expect(perft(p, 1)).toBe(48);
    expect(perft(p, 2)).toBe(2039);
    expect(perft(p, 3)).toBe(97862);
  });
  it('pozisyon 3 (gecerken alma ve acmaz)', () => {
    const p = Position.fromFEN('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
    expect(perft(p, 1)).toBe(14);
    expect(perft(p, 2)).toBe(191);
    expect(perft(p, 3)).toBe(2812);
    expect(perft(p, 4)).toBe(43238);
  });
  it('pozisyon 4 (terfi, rok hakki)', () => {
    const p = Position.fromFEN('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1');
    expect(perft(p, 1)).toBe(6);
    expect(perft(p, 2)).toBe(264);
    expect(perft(p, 3)).toBe(9467);
  });
  it('pozisyon 5', () => {
    const p = Position.fromFEN('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8');
    expect(perft(p, 1)).toBe(44);
    expect(perft(p, 2)).toBe(1486);
    expect(perft(p, 3)).toBe(62379);
  });
  it('make/unmake pozisyonu bozmaz', () => {
    const fen = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
    const p = Position.fromFEN(fen);
    perft(p, 3);
    expect(p.fen()).toBe(fen);
  });
});

describe('Satranc: oyun sonu ve kurallar', () => {
  it('coban mati', () => {
    const g = play(new Game(), 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7');
    expect(g.played[g.played.length - 1]!.san).toBe('Qxf7#');
    expect(g.status()).toEqual({ over: true, winner: 1, reason: 'checkmate' });
    expect(g.legal()).toEqual([]);
    expect(g.play('e8f7')).toBeNull();
  });
  it('pat', () => {
    const g = new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(g.status()).toEqual({ over: true, winner: 0, reason: 'stalemate' });
  });
  it('yetersiz materyal', () => {
    expect(new Game('8/8/4k3/8/8/3K4/8/8 w - - 0 1').status()).toMatchObject({ reason: 'insufficient' });
    expect(new Game('8/8/4k3/8/8/3KN3/8/8 w - - 0 1').status()).toMatchObject({ reason: 'insufficient' });
    expect(new Game('8/8/4kb2/8/8/3KB3/8/8 w - - 0 1').status()).toMatchObject({ reason: 'insufficient' }); // ayni renk filler
    expect(new Game('8/8/4k1b1/8/8/3KB3/8/8 w - - 0 1').status()).toMatchObject({ over: false }); // farkli renk filler
    expect(new Game('8/8/4k3/8/8/3KNN2/8/8 w - - 0 1').status()).toMatchObject({ over: false });
  });
  it('50 hamle kurali', () => {
    const g = new Game('8/8/4k3/8/8/3K4/8/R7 w - - 99 80');
    expect(g.status().over).toBe(false);
    play(g, 'a1a2');
    expect(g.status()).toMatchObject({ over: true, reason: 'fifty' });
    g.undo();
    play(g, 'a1a6');
    expect(g.status()).toMatchObject({ over: true, reason: 'fifty' });
  });
  it('uc kez tekrar', () => {
    const g = play(new Game(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
    expect(g.status().over).toBe(false);
    play(g, 'f6g8');
    expect(g.status()).toMatchObject({ over: true, winner: 0, reason: 'threefold' });
  });
  it('rok: kisa/uzun, hak kaybi, tehdit altindan gecilemez', () => {
    let g = new Game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    expect(g.play('e1g1')!.san).toBe('O-O');
    expect(g.pos.board[5]).toBe(4);
    expect(g.play('e8c8')!.san).toBe('O-O-O');
    expect(g.pos.board[59]).toBe(-4);
    // kale oynadi -> o taraf rok yok
    g = play(new Game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'h1h2 a8a7 h2h1 a7a8');
    expect(g.play('e1g1')).toBeNull();
    expect(g.play('e1c1')).not.toBeNull();
    // f1 tehdit altinda -> kisa rok yok
    g = new Game('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(g.play('e1g1')).toBeNull();
    // sah tehdit altinda -> rok yok
    g = new Game('4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1');
    expect(g.play('e1g1')).toBeNull();
    expect(g.play('e1c1')).toBeNull();
    // kale alindi -> hak gider
    g = play(new Game('r3k2r/8/8/8/8/8/6b1/R3K2R b KQkq - 0 1'), 'g2h1');
    expect(g.pos.castleStr()).toBe('Qkq');
  });
  it('gecerken alma ve hakkin bir hamlede dusmesi', () => {
    const g = play(new Game(), 'e2e4 a7a6 e4e5 d7d5');
    expect(g.play('e5d6')!.san).toBe('exd6');
    expect(g.pos.board[35]).toBe(0); // d5 piyonu alindi
    const h = play(new Game(), 'e2e4 a7a6 e4e5 d7d5 a2a3 a6a5');
    expect(h.play('e5d6')).toBeNull();
  });
  it('terfi: dort secenek, vezir disi terfi ve terfiyle mat', () => {
    let g = new Game('8/P5k1/8/8/8/8/8/K7 w - - 0 1');
    expect(g.legal().filter((m) => m.from === 48).length).toBe(4);
    expect(g.play('a7a8n')!.san).toBe('a8=N');
    expect(g.pos.board[56]).toBe(2);
    g = new Game('k7/2P5/1K6/8/8/8/8/8 w - - 0 1');
    expect(g.play('c7c8q')!.san).toBe('c8=Q#');
    expect(g.status()).toMatchObject({ over: true, winner: 1, reason: 'checkmate' });
  });
  it('SAN ayristirma (ayni kareye giden iki at/kale)', () => {
    const g = new Game('4k3/8/8/8/8/8/4K3/R6R w - - 0 1');
    expect(g.play('a1d1')!.san).toBe('Rad1');
    const h = new Game('4k3/8/8/8/8/2N3N1/8/4K3 w - - 0 1');
    expect(h.play('c3e2')!.san).toBe('Nce2');
    const r = new Game('4k3/R7/8/8/8/8/8/R3K3 w - - 0 1');
    expect(r.play('a1a4')!.san).toBe('R1a4');
  });
  it('geri alma ve PGN', () => {
    const g = play(new Game(), 'e2e4 e7e5 g1f3');
    g.undo();
    expect(g.pos.fen()).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2');
    play(g, 'g1f3 b8c6');
    expect(g.pgn()).toContain('1. e4 e5 2. Nf3 Nc6 *');
  });
  it('alinan taslar', () => {
    const g = play(new Game(), 'e2e4 d7d5 e4d5 d8d5');
    const [w, b] = g.captured();
    expect(w).toEqual([1]);
    expect(b).toEqual([1]);
  });
});
