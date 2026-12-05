// Masadaki durum degistikce dogru sesi calar (bota karsi ve cevrimici masalar ayni kancayi kullanir).
// Durumu bir onceki haliyle karsilastirir: hangi olay olduysa onun sesi.
import { useEffect, useRef } from 'react';
import { play, type Sfx } from './sfx';

export type SoundGame = 'pisti' | 'tavla' | 'okey' | 'okey101';

interface Snap {
  ev: string; // son olayin anahtari
  evType: string;
  evPisti: boolean;
  evFrom: string;
  hand: number; // el / oyun numarasi
  dealt: number; // eldeki toplam kart (Pisti dagitim)
  dice: string;
  moves: number;
  over: boolean;
  myTurn: boolean;
}

const sum = (xs: number[] | undefined) => (xs ?? []).reduce((a, b) => a + b, 0);

function snap(game: SoundGame, s: any, me: number): Snap {
  const e = s?.lastEvent ?? null;
  const base = {
    ev: e ? JSON.stringify([e.type, e.seat, e.card?.id ?? e.tile?.id ?? null, e.from ?? null, s.moves ?? null]) : '',
    evType: e?.type ?? '',
    evPisti: !!e?.pisti,
    evFrom: e?.from ?? '',
    dice: '',
    moves: 0,
  };
  switch (game) {
    case 'pisti':
      return {
        ...base,
        hand: s.handNo ?? 0,
        dealt: s.handCounts ? sum(s.handCounts) : sum((s.hands ?? []).map((h: unknown[]) => h.length)),
        over: s.phase === 'handOver' || s.phase === 'gameOver',
        myTurn: s.phase === 'playing' && s.turn === me,
      };
    case 'tavla':
      return {
        ...base,
        ev: '',
        hand: s.gameNo ?? 0,
        dealt: 0,
        dice: s.phase === 'moving' ? `m${s.turn}` : s.passed != null ? `p${s.passed}${JSON.stringify(s.rolled)}` : '',
        moves: s.movesThisTurn?.length ?? 0,
        over: s.phase === 'gameOver' || s.phase === 'matchOver',
        myTurn: s.phase === 'rolling' && s.turn === me,
      };
    default:
      return {
        ...base,
        hand: s.handNo ?? 0,
        dealt: 0,
        over: s.phase === 'handOver' || s.phase === 'gameOver',
        myTurn: s.phase === 'draw' && s.turn === me,
      };
  }
}

function soundFor(game: SoundGame, a: Snap, b: Snap): Sfx | null {
  if (b.over && !a.over) return 'win';
  if (b.hand !== a.hand) return game === 'pisti' ? 'shuffle' : game === 'tavla' ? null : 'tileShuffle';
  if (game === 'tavla') {
    if (b.dice && b.dice !== a.dice) return 'dice';
    if (b.moves > a.moves) return 'checker';
    return null;
  }
  if (b.ev && b.ev !== a.ev) {
    if (game === 'pisti') return b.evType === 'capture' ? (b.evPisti ? 'pisti' : 'cardTake') : 'card';
    switch (b.evType) {
      case 'draw':
        return 'tileDraw';
      case 'take':
      case 'return':
        return 'tileDraw';
      case 'discard':
      case 'show':
        return 'tile';
      case 'open':
      case 'lay':
      case 'attach':
      case 'swap':
        return 'tileLay';
      case 'finish':
        return 'tileLay';
    }
  }
  if (game === 'pisti' && b.dealt > a.dealt) return 'cardDraw';
  return null;
}

/** Oyun durumunu izler ve hamlelere uygun sesi calar. */
export function useGameSounds(game: SoundGame, state: unknown, mySeat: number) {
  const prev = useRef<Snap | null>(null);
  useEffect(() => {
    if (!state) return;
    const b = snap(game, state, mySeat);
    const a = prev.current;
    prev.current = b;
    if (!a) return; // ilk acilista ses yok
    const s = soundFor(game, a, b);
    if (s) play(s);
    if (b.myTurn && !a.myTurn && !b.over) setTimeout(() => play('turn'), s ? 260 : 0);
  }, [game, state, mySeat]);
}
