// Test donemi hata bildirimi: 🐞 dugmesi + kendiliginden hata yakalama.
// Sadece sunucuda testMode acikken calisir (yayinda kapatilir).
import { useEffect } from 'react';
import { callGame } from '../net/supabase';
import { captureError, crumb, getCrumbs, getErrors, getScreen, getSnapshot, setErrorListener, setSnapshot, type CapturedError, type GameSnapshot } from './trail';

declare const __APP_VERSION__: string;
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

let enabled = false;
const pending: CapturedError[] = [];
const sentFingerprints = new Set<string>();
let autoSent = 0;

/** Sunucudan testMode bilgisi gelince cagrilir. */
export function setBugReporting(on: boolean) {
  enabled = on;
  if (on) for (const e of pending.splice(0)) void autoReport(e);
  else pending.length = 0;
}
export const bugReportingOn = () => enabled;

function device() {
  const nav = navigator as Navigator & { connection?: { effectiveType?: string; downlink?: number }; deviceMemory?: number };
  return {
    ua: navigator.userAgent,
    pi: /PiBrowser/i.test(navigator.userAgent),
    lang: navigator.language,
    w: window.innerWidth,
    h: window.innerHeight,
    dpr: window.devicePixelRatio,
    orientation: window.innerWidth > window.innerHeight ? 'yatay' : 'dikey',
    net: nav.connection ? `${nav.connection.effectiveType ?? '?'} ${nav.connection.downlink ?? '?'}Mbps` : undefined,
    mem: nav.deviceMemory,
    online: navigator.onLine,
  };
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function packet(extra: Record<string, unknown>) {
  const snap: GameSnapshot | null = getSnapshot();
  return {
    screen: getScreen(),
    game: snap?.game,
    roomId: snap?.roomId,
    context: snap ? { mode: snap.mode, state: snap.state } : {},
    breadcrumbs: getCrumbs(),
    errors: getErrors(),
    device: device(),
    appVersion: APP_VERSION,
    ...extra,
  };
}

/** 🐞 dugmesine basildigi an: ekrandaki durum dondurulur (form acikken oyun ilerlese bile). */
export function capturePacket() {
  crumb('info', '🐞 basildi');
  return packet({});
}

/** Formdaki secim ve notla birlikte gonderir. */
export async function sendBugReport(pkt: Record<string, unknown>, category: string, note: string) {
  return callGame<{ ok: boolean; id: number }>('bugReport', { ...pkt, kind: 'manual', category, note: note.trim() || null });
}

async function autoReport(e: CapturedError) {
  if (!enabled) {
    if (pending.length < 5) pending.push(e);
    return;
  }
  // Ayni hata bir oturumda bir kez; oturum basina en fazla 10 otomatik bildirim
  const fp = 'client:' + hash(e.message + '|' + (e.stack ?? '').split('\n')[1]);
  if (sentFingerprints.has(fp) || autoSent >= 10) return;
  sentFingerprints.add(fp);
  autoSent++;
  try {
    await callGame('bugReport', packet({ kind: 'auto', fingerprint: fp }));
  } catch {
    /* bildirim gonderilemezse oyunu bozma */
  }
}

let installed = false;
/** Sayfa acilisinda bir kez: hatalari ve dokunuslari yakala. */
export function installBugCapture() {
  if (installed) return;
  installed = true;
  setErrorListener((e) => {
    // sunucunun kendi 500'leri zaten sunucuda kaydediliyor
    if (e.source === 'api') return;
    void autoReport(e);
  });
  window.addEventListener('error', (ev) => {
    if (!ev.message) return; // kaynak yukleme hatalari (resim vb.)
    captureError(ev.message, ev.error?.stack, 'window');
  });
  window.addEventListener('unhandledrejection', (ev) => {
    const r = ev.reason;
    const msg = r instanceof Error ? r.message : String(r);
    // sunucunun "kural" ya da "yetki" cevaplari hata sayilmaz; gercek beklenmeyen hatalar sayilir
    if (r && typeof r === 'object' && 'status' in r && Number((r as { status: number }).status) < 500 && Number((r as { status: number }).status) > 0) return;
    captureError(msg, r instanceof Error ? r.stack : undefined, 'promise');
  });
  // Dokunuslar: dugme/ogelerin kisa adi (kisisel yazi icerigi degil)
  document.addEventListener(
    'click',
    (ev) => {
      const el = (ev.target as HTMLElement | null)?.closest('button, a, [role=button], [data-crumb]') as HTMLElement | null;
      if (!el || el.closest('.bugfab, .bugsheet')) return;
      const label = el.dataset.crumb || el.getAttribute('aria-label') || el.textContent?.trim() || el.className;
      crumb('tap', String(label).slice(0, 60));
    },
    { capture: true, passive: true },
  );
  // Donma algilama: ana is parcacigi 4 sn'den uzun kilitlenirse kaydet
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    if (now - last > 5000 && document.visibilityState === 'visible') crumb('info', `donma ~${Math.round((now - last) / 1000)} sn`);
    last = now;
  }, 1000);
}

/** Oyun ekranlari durumlarini kaydeder; ekran kapaninca silinir. */
export function useBugSnapshot(fn: () => GameSnapshot) {
  setSnapshot(fn);
  useEffect(() => () => setSnapshot(null), []);
}

export interface MyReport {
  id: number;
  kind: string;
  category: string | null;
  note: string | null;
  status: string;
  resolution: string | null;
  created_at: string;
  updated_at: string;
}
export const myReports = () => callGame<{ reports: MyReport[] }>('myReports', {});
