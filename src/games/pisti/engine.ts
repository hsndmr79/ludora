// Pisti kural motoru - saf fonksiyonlar. Ayni kod ileride sunucuda hamle dogrulamasi icin kullanilacak.
//
// Kurallar (Turkiye'de yaygin hali):
// - 52'lik deste. Ortaya 4 kart (3 kapali + en ustte 1 acik), her oyuncuya 4'er kart.
// - Eller bitince desteden yeniden 4'er kart dagitilir; deste bitince el (tur) biter.
// - Ortadaki en ustteki kartla ayni degerde kart ya da Vale atan, yerdeki tum kartlari alir.
// - Yerde tek kart varken ayni degerdeki kartla almak PISTI (10 puan); Vale ile Vale pistisi 20 puan.
// - Puanlar: her As 1, her Vale 1, Karo 10'u 3, Sinek 2'si 2, en cok kart alan taraf 3 (esitlikte kimse).
// - El sonunda yerde kalan kartlari son alan oyuncu alir.
// - Oyun, masa acilirken secilen el sayisi (1/3/5/9/13) oynanana kadar surer; en cok puan alan kazanir.
//   (Eski masalar / turnuvalar: hedef puana ulasilana kadar.)

import { createDeck, shuffle, type Card, type Rng } from '../cards';

export interface PistiConfig {
  players: 2 | 4;
  /** 4 kiside esli oyun: 0+2 ve 1+3 ayni takim. */
  teams: boolean;
  target: number;
  /** Oynanacak el (deste) sayisi; verilirse hedef puan yerine bu kullanilir. */
  hands?: number;
}

export interface PistiEvent {
  type: 'play' | 'capture';
  seat: number;
  card: Card;
  /** capture ise alinan kartlar (oynanan kart dahil). */
  taken?: Card[];
  pisti?: 0 | 10 | 20;
}

export interface SideHandScore {
  cards: number;
  aces: number;
  jacks: number;
  tenOfDiamonds: number;
  twoOfClubs: number;
  majority: number;
  pisti: number;
  total: number;
}

export interface PistiState {
  config: PistiConfig;
  deck: Card[];
  /** Ortadaki kartlar; son eleman en ustteki. */
  pile: Card[];
  /** Ortadaki kapali kart sayisi (el basindaki 3 kapali kart, alinana kadar). */
  pileHidden: number;
  hands: Card[][];
  /** Her oyuncunun bu elde aldigi kartlar. */
  captured: Card[][];
  /** Her oyuncunun bu elde yaptigi pisti puani. */
  pistiPoints: number[];
  turn: number;
  dealer: number;
  lastCapturer: number | null;
  handNo: number;
  /** Taraf (takim veya oyuncu) bazinda toplam puan. */
  totals: number[];
  phase: 'playing' | 'handOver' | 'gameOver';
  lastEvent: PistiEvent | null;
  /** Son biten elin taraf bazli puan dokumu. */
  lastHandScores: SideHandScore[] | null;
  winnerSide: number | null;
  /** Toplam hamle sayisi (ekranin yeni hamleyi tanimasi icin). */
  moves: number;
}

export class PistiError extends Error {}

export const sideCount = (c: PistiConfig) => (c.players === 4 && c.teams ? 2 : c.players);
export const sideOf = (c: PistiConfig, seat: number) => (c.players === 4 && c.teams ? seat % 2 : seat);

const HAND_SIZE = 4;

export function newGame(config: PistiConfig, rng: Rng, dealer = 0): PistiState {
  if (config.players !== 2 && config.players !== 4) throw new PistiError('players must be 2 or 4');
  if (config.teams && config.players !== 4) throw new PistiError('teams only with 4 players');
  const base: PistiState = {
    config,
    deck: [],
    pile: [],
    pileHidden: 0,
    hands: [],
    captured: [],
    pistiPoints: [],
    turn: 0,
    dealer,
    lastCapturer: null,
    handNo: 0,
    totals: Array(sideCount(config)).fill(0),
    phase: 'playing',
    lastEvent: null,
    lastHandScores: null,
    winnerSide: null,
    moves: 0,
  };
  return startHand(base, rng);
}

function startHand(prev: PistiState, rng: Rng): PistiState {
  const n = prev.config.players;
  const deck = shuffle(createDeck(), rng);
  const pile = deck.splice(0, 4);
  const hands = Array.from({ length: n }, () => deck.splice(0, HAND_SIZE));
  return {
    ...prev,
    deck,
    pile,
    pileHidden: 3,
    hands,
    captured: Array.from({ length: n }, () => []),
    pistiPoints: Array(n).fill(0),
    turn: (prev.dealer + 1) % n,
    lastCapturer: null,
    handNo: prev.handNo + 1,
    phase: 'playing',
    lastEvent: null,
  };
}

/** Bir sonraki ele gec (el sonu ekranindan sonra cagrilir). Dagitici bir sonraki oyuncuya gecer. */
export function nextHand(state: PistiState, rng: Rng): PistiState {
  if (state.phase !== 'handOver') throw new PistiError('hand is not over');
  return startHand({ ...state, dealer: (state.dealer + 1) % state.config.players }, rng);
}

/** Bu kart oynanirsa yerdekiler alinir mi? */
export function wouldCapture(pile: readonly Card[], card: Card): boolean {
  if (pile.length === 0) return false;
  const top = pile[pile.length - 1];
  return card.rank === top.rank || card.rank === 'J';
}

export function playCard(state: PistiState, seat: number, cardId: string): PistiState {
  if (state.phase !== 'playing') throw new PistiError('not playing');
  if (seat !== state.turn) throw new PistiError('not your turn');
  const hand = state.hands[seat];
  const idx = hand.findIndex((c) => c.id === cardId);
  if (idx < 0) throw new PistiError('card not in hand');

  const card = hand[idx];
  const hands = state.hands.map((h, i) => (i === seat ? h.filter((_, j) => j !== idx) : h));
  let pile = state.pile;
  let pileHidden = state.pileHidden;
  let captured = state.captured;
  let pistiPoints = state.pistiPoints;
  let lastCapturer = state.lastCapturer;
  let event: PistiEvent;

  if (wouldCapture(pile, card)) {
    const top = pile[pile.length - 1];
    let pisti: 0 | 10 | 20 = 0;
    if (pile.length === 1 && card.rank === top.rank) pisti = card.rank === 'J' ? 20 : 10;
    const taken = [...pile, card];
    captured = captured.map((c, i) => (i === seat ? [...c, ...taken] : c));
    if (pisti) pistiPoints = pistiPoints.map((p, i) => (i === seat ? p + pisti : p));
    pile = [];
    pileHidden = 0;
    lastCapturer = seat;
    event = { type: 'capture', seat, card, taken, pisti };
  } else {
    pile = [...pile, card];
    event = { type: 'play', seat, card };
  }

  let next: PistiState = {
    ...state,
    hands,
    pile,
    pileHidden,
    captured,
    pistiPoints,
    lastCapturer,
    turn: (seat + 1) % state.config.players,
    lastEvent: event,
    moves: state.moves + 1,
  };

  if (next.hands.every((h) => h.length === 0)) {
    if (next.deck.length > 0) {
      const deck = next.deck.slice();
      next = { ...next, hands: next.hands.map(() => deck.splice(0, HAND_SIZE)), deck };
    } else {
      next = finishHand(next);
    }
  }
  return next;
}

function finishHand(state: PistiState): PistiState {
  let captured = state.captured;
  // Yerde kalan kartlar son alana gider.
  if (state.pile.length > 0 && state.lastCapturer !== null) {
    const lc = state.lastCapturer;
    captured = captured.map((c, i) => (i === lc ? [...c, ...state.pile] : c));
  }
  const scores = scoreHand(state.config, captured, state.pistiPoints);
  const totals = state.totals.map((t, i) => t + scores[i].total);

  let phase: PistiState['phase'] = 'handOver';
  let winnerSide: number | null = null;
  const best = Math.max(...totals);
  const done = state.config.hands ? state.handNo >= state.config.hands : best >= state.config.target;
  if (done) {
    const leaders = totals.flatMap((t, i) => (t === best ? [i] : []));
    if (leaders.length === 1) {
      phase = 'gameOver';
      winnerSide = leaders[0];
    }
    // Esitlikte bir el daha oynanir.
  }

  return {
    ...state,
    captured,
    pile: [],
    pileHidden: 0,
    totals,
    phase,
    winnerSide,
    lastHandScores: scores,
  };
}

export function scoreHand(config: PistiConfig, captured: Card[][], pistiPoints: number[]): SideHandScore[] {
  const sides = sideCount(config);
  const res: SideHandScore[] = Array.from({ length: sides }, () => ({
    cards: 0,
    aces: 0,
    jacks: 0,
    tenOfDiamonds: 0,
    twoOfClubs: 0,
    majority: 0,
    pisti: 0,
    total: 0,
  }));
  captured.forEach((cards, seat) => {
    const s = res[sideOf(config, seat)];
    s.pisti += pistiPoints[seat] ?? 0;
    for (const c of cards) {
      s.cards++;
      if (c.rank === 'A') s.aces++;
      if (c.rank === 'J') s.jacks++;
      if (c.id === '10D') s.tenOfDiamonds = 3;
      if (c.id === '2C') s.twoOfClubs = 2;
    }
  });
  const maxCards = Math.max(...res.map((r) => r.cards));
  const holders = res.filter((r) => r.cards === maxCards);
  if (holders.length === 1) holders[0].majority = 3;
  for (const r of res) r.total = r.aces + r.jacks + r.tenOfDiamonds + r.twoOfClubs + r.majority + r.pisti;
  return res;
}

/** Oyuncunun gorebilecegi bilgi: kendi eli + ortadaki acik kartlar. (Sunucu bunu gonderecek.) */
export function visibleTopCard(state: PistiState): Card | null {
  return state.pile.length ? state.pile[state.pile.length - 1] : null;
}
