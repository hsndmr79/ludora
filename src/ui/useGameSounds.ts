// Masadaki durum degistikce dogru sesi calar (bota karsi ve cevrimici masalar ayni kancayi kullanir).
// Durumu bir onceki haliyle karsilastirir: hangi olay olduysa onun sesi.
import { useEffect, useRef } from 'react';
import { play, type Sfx } from './sfx';

export type SoundGame = 'pisti' | 'tavla' | 'okey' | 'okey101' | 'batak' | 'poker';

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
  won: boolean | null; // el/oyun bitince: kazandim / kaybettim / belli degil
  myTurn: boolean;
}

const sum = (xs: number[] | undefined) => (xs ?? []).reduce((a, b) => a + b, 0);

/** Biten elde ya da oyunda ben (veya takimim) kazandi mi? Kazanan yoksa null. */
export function outcome(game: SoundGame, s: any, me: number): boolean | null {
  const end = s?.phase === 'gameOver' || s?.phase === 'matchOver';
  if (!end && s?.phase !== 'handOver') return null;
  let w: number | null | undefined;
  let team = false;
  switch (game) {
    case 'pisti':
      w = s.winnerSide;
      if (w == null) return null;
      return w === (s.config?.players === 4 && s.config?.teams ? me % 2 : me);
    case 'tavla':
      w = s.lastResult?.winner;
      break;
    case 'okey101':
      w = end ? s.winner : s.result?.winner;
      team = !!s.config?.teams;
      break;
    case 'okey':
      w = end ? s.winner : s.result?.winner;
      break;
    default: // batak, poker: ara ellerde tek kazanan yok
      w = end ? s.winner : null;
  }
  if (w == null) return null;
  return team ? w % 2 === me % 2 : w === me;
}

function snap(game: SoundGame, s: any, me: number): Snap {
  const e = s?.lastEvent ?? null;
  const base = {
    ev: e ? JSON.stringify([e.type, e.seat, e.card?.id ?? e.tile?.id ?? null, e.from ?? null, s.moves ?? null]) : '',
    evType: e?.type ?? '',
    evPisti: !!e?.pisti,
    evFrom: e?.from ?? '',
    dice: '',
    moves: 0,
    won: outcome(game, s, me),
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
    case 'batak':
      return {
        ...base,
        hand: s.handNo ?? 0,
        dealt: 0,
        over: s.phase === 'handOver' || s.phase === 'gameOver',
        myTurn: (s.phase === 'bid' || s.phase === 'trump' || s.phase === 'play') && s.turn === me,
      };
    case 'poker':
      return {
        ...base,
        hand: s.handNo ?? 0,
        dealt: (s.board ?? []).length,
        over: s.phase === 'gameOver',
        myTurn: s.phase === 'betting' && s.turn === me,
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
  if (b.over && !a.over) return document.documentElement.dataset.watching || b.won === null ? 'handEnd' : b.won ? 'win' : 'lose';
  if (b.hand !== a.hand) return game === 'pisti' || game === 'batak' || game === 'poker' ? 'shuffle' : game === 'tavla' ? null : 'tileShuffle';
  if (game === 'poker') {
    if (b.dealt > a.dealt) return 'cardDraw';
    if (b.ev && b.ev !== a.ev) return b.evType === 'fold' ? 'card' : b.evType === 'check' ? 'tile' : b.evType === 'win' ? 'cardTake' : 'chip';
    return null;
  }
  if (game === 'batak') {
    if (b.ev && b.ev !== a.ev) return b.evType === 'trick' ? 'cardTake' : b.evType === 'play' ? 'card' : b.evType === 'trump' ? 'notify' : 'chip';
    return null;
  }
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
  const waitSince = useRef(Date.now());
  useEffect(() => {
    if (!state) return;
    const b = snap(game, state, mySeat);
    const a = prev.current;
    prev.current = b;
    if (!a) return; // ilk acilista ses yok
    const s = soundFor(game, a, b);
    if (s) play(s);
    // Zil + not: rakipler en az 3 sn oynadiysa (oyuncu dikkatini dagitmis olabilir). Hizli bot
    // turlarinda her elde zil calmasin diye.
    if (a.myTurn && !b.myTurn) waitSince.current = Date.now();
    if (b.myTurn && !a.myTurn && !b.over && !document.documentElement.dataset.autopilot && !document.documentElement.dataset.watching && Date.now() - waitSince.current >= 3000) {
      setTimeout(() => play('turn'), s ? 260 : 0);
      turnAlert();
    }
  }, [game, state, mySeat]);
}

/** Sira sana geldi: kisa titresim, ekranda "Sira sende!" notu, sekme arkadaysa baslikta uyari. */
function turnAlert() {
  try {
    navigator.vibrate?.([70, 50, 70]);
  } catch {
    /* titresim yoksa sorun degil */
  }
  const label = getComputedStyle(document.documentElement).getPropertyValue('--your-turn').trim().replace(/^["']|["']$/g, '') || '🔔';
  document.querySelector('.turntoast')?.remove();
  const el = document.createElement('div');
  el.className = 'turntoast';
  el.setAttribute('role', 'status');
  el.textContent = `🔔 ${label}`;
  // Oyun alani (#root) yatay modda dondurulur; not da onun icinde olmali, yoksa dik gorunur.
  (document.getElementById('root') ?? document.body).appendChild(el);
  window.setTimeout(() => el.remove(), 1900);
  if (document.hidden) {
    const old = document.title;
    let n = 0;
    const id = window.setInterval(() => {
      document.title = n++ % 2 ? old : `🔔 ${label}`;
      if (!document.hidden || n > 20) {
        window.clearInterval(id);
        document.title = old;
      }
    }, 800);
  }
}
