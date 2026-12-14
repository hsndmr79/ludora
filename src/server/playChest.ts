// Masa sandiklari: oyuncu masada oynarken gun icinde sirayla 10, 15, 20 ve 30 dakikada bir sandik acilir.
// Her sandik az miktarda cip verir. Cip Pi'ye veya paraya cevrilemez; sandik satin alinamaz.

export const CHEST_STEPS: { min: number; chips: number }[] = [
  { min: 10, chips: 100 },
  { min: 15, chips: 150 },
  { min: 20, chips: 200 },
  { min: 30, chips: 300 },
];

export interface ChestState {
  /** Oyuncunun yerel gunu (YYYY-MM-DD); gun degisince sandiklar bastan baslar. */
  day: string;
  /** Siradaki sandik (CHEST_STEPS indeksi); CHEST_STEPS.length = bugunku sandiklar bitti. */
  idx: number;
  /** Siradaki sandigin acilabilecegi an (ms). */
  readyAt: number;
}

/** Kayitli durum bugune ait degilse ilk sandigin sayaci simdi baslar. */
export function chestFor(raw: unknown, day: string, now: number): ChestState {
  const r = raw as Partial<ChestState> | null | undefined;
  if (r && r.day === day && Number.isInteger(r.idx) && Number.isFinite(r.readyAt)) return { day, idx: r.idx as number, readyAt: r.readyAt as number };
  return { day, idx: 0, readyAt: now + CHEST_STEPS[0].min * 60_000 };
}

/** Sandik acilabiliyorsa odul ve yeni durum; degilse null. Siradaki sandigin sayaci acilis aninda baslar. */
export function openChest(s: ChestState, now: number): { state: ChestState; chips: number } | null {
  if (s.idx >= CHEST_STEPS.length || now < s.readyAt) return null;
  const chips = CHEST_STEPS[s.idx].chips;
  const idx = s.idx + 1;
  const readyAt = idx < CHEST_STEPS.length ? now + CHEST_STEPS[idx].min * 60_000 : 0;
  return { state: { day: s.day, idx, readyAt }, chips };
}

/** Istemciye giden ozet. */
export function chestView(s: ChestState, now: number) {
  const done = s.idx >= CHEST_STEPS.length;
  return {
    done,
    step: s.idx,
    total: CHEST_STEPS.length,
    chips: done ? 0 : CHEST_STEPS[s.idx].chips,
    leftMs: done ? 0 : Math.max(0, s.readyAt - now),
  };
}
