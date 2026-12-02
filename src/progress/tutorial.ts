// Ogretici ve ipucu baloncuklari: her oyun ilk acildiginda rehberli adimlar (atlanabilir, sonra tekrar acilabilir).
const KEY = 'ludora.tutorials';

function read(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}
export const tutorialSeen = (game: string) => !!read()[game];
export function markTutorial(game: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [game]: true }));
  } catch {
    /* yok say */
  }
}
export function resetTutorials() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* yok say */
  }
}
