// Test donemi icin hafif "iz" kaydi: son 50 islem, son hatalar ve o anki oyun durumu.
// Hicbir yere kendiliginden gonderilmez; sadece hata bildiriminde (🐞) pakete eklenir.
// Baska modul import etmez (dongusel bagimlilik olmasin).

export interface Crumb {
  t: number; // ms (sayfa acilisindan beri)
  k: string; // tur: nav | tap | api | err | game | info
  m: string; // kisa aciklama
}
export interface CapturedError {
  t: number;
  message: string;
  stack?: string;
  source?: string;
}

const MAX_CRUMBS = 50;
const MAX_ERRORS = 10;
const crumbs: Crumb[] = [];
const errors: CapturedError[] = [];
const t0 = performance.now();

export function crumb(k: string, m: string) {
  crumbs.push({ t: Math.round(performance.now() - t0), k, m: m.slice(0, 160) });
  if (crumbs.length > MAX_CRUMBS) crumbs.shift();
}

type ErrorListener = (e: CapturedError) => void;
let onError: ErrorListener | null = null;
export function setErrorListener(fn: ErrorListener | null) {
  onError = fn;
}

export function captureError(message: string, stack?: string, source?: string) {
  const e: CapturedError = { t: Math.round(performance.now() - t0), message: message.slice(0, 500), stack: stack?.split('\n').slice(0, 8).join('\n'), source };
  errors.push(e);
  if (errors.length > MAX_ERRORS) errors.shift();
  crumb('err', e.message);
  onError?.(e);
}

export const getCrumbs = () => crumbs.slice();
export const getErrors = () => errors.slice();

// ---- O anki ekran ve oyun durumu ----
export interface GameSnapshot {
  game: string; // pisti | tavla | okey | okey101
  mode: 'bot' | 'online';
  roomId?: string;
  state: unknown;
}
let screen = 'home';
let snapshot: (() => GameSnapshot) | null = null;

export function setScreen(name: string) {
  if (name !== screen) crumb('nav', name);
  screen = name;
}
export const getScreen = () => screen;

/** Oyun ekranlari kendi durumlarini kaydeder; bildirim aninda okunur. */
export function setSnapshot(fn: (() => GameSnapshot) | null) {
  snapshot = fn;
}
export function getSnapshot(): GameSnapshot | null {
  try {
    return snapshot ? snapshot() : null;
  } catch {
    return null;
  }
}
