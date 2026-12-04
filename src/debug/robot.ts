// Test robotu modu: adres sonuna ?robot=1 eklenince bota karsi oyunlarda oyuncunun yerine de bot oynar
// ve beklemeler 5 kat hizlanir. Otomatik ekran testleri (Playwright) oyunlari bastan sona boyle oynatir.
// Sadece o tarayicidaki yerel bot oyununu etkiler; online masalara ve sunucuya etkisi yoktur.

export const ROBOT = typeof location !== 'undefined' && new URLSearchParams(location.search).has('robot');

export function installRobot() {
  if (!ROBOT) return;
  const orig = window.setTimeout.bind(window);
  (window as unknown as { setTimeout: typeof window.setTimeout }).setTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]) =>
    orig(fn, Math.max(0, (ms ?? 0) / 5), ...args)) as typeof window.setTimeout;
  document.documentElement.dataset.robot = '1';
}
