// Telefona bildirim (Web Push): izin, cihaz kaydi, dil degisince yazilari yenileme, ekran acik/kapali bilgisi.
import i18n from '../i18n';
import { callGame, onlineAvailable } from './supabase';
import { inPiBrowser } from './pi';

const ON_KEY = 'ludora.push';
const GAMES = ['pisti', 'tavla', 'okey', 'canak', 'okey101', 'batak', 'poker', 'bilardo', 'satranc', 'rulet'];

const read = () => {
  try {
    return localStorage.getItem(ON_KEY);
  } catch {
    return null;
  }
};
const write = (v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(ON_KEY);
    else localStorage.setItem(ON_KEY, v);
  } catch {
    /* yok say */
  }
};

/** 'install': iPhone'da bildirim yalnizca ana ekrana eklenmis uygulamada calisir. */
export type PushState = 'on' | 'ask' | 'off' | 'denied' | 'install' | 'none';
export function pushState(): PushState {
  if (!onlineAvailable || inPiBrowser() || !window.isSecureContext) return 'none';
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return ios && !window.matchMedia('(display-mode: standalone)').matches ? 'install' : 'none';
  }
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'default') return 'ask';
  return read() ? 'on' : 'off';
}

/** Bildirim yazilari oyuncunun dilinde; sunucu {name} ve {game} yerlerini doldurur. */
const texts = () => ({
  t: Object.fromEntries((['turn', 'invite', 'match', 'weekly'] as const).map((k) => [k, i18n.t(`push.msg.${k}`)])),
  g: Object.fromEntries(GAMES.map((g) => [g, i18n.t(`games.${g}.name`)])),
});

async function register(sub: PushSubscription) {
  const j = sub.toJSON();
  await callGame('pushSubscribe', { sub: { endpoint: sub.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth }, texts: texts() });
}

const keyBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function worker() {
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}

/** Izin ister ve cihazi kaydeder. Basarisizsa false. */
export async function enablePush(): Promise<boolean> {
  try {
    // Izin sorusu dokunusla ayni anda acilmali: once izin, sonra ag istekleri
    if ((await Notification.requestPermission()) !== 'granted') return false;
    const { key } = await callGame<{ key: string | null }>('pushKey', {});
    if (!key) return false;
    const reg = await worker();
    const old = await reg.pushManager.getSubscription();
    if (old && read() !== key) await old.unsubscribe();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    await register(sub);
    write(key);
    return true;
  } catch {
    return false;
  }
}

export async function disablePush() {
  write(null);
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!sub) return;
  await callGame('pushUnsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/** Uygulama acikken: kaydi (hesap, dil) guncel tutar ve ekranin acik olup olmadigini bildirir. Temizleme fonksiyonu doner. */
export function keepPushFresh(): () => void {
  if (pushState() !== 'on') return () => {};
  let sub: PushSubscription | null = null;
  let live = true;
  const seen = () => sub && callGame('pushVisible', { endpoint: sub.endpoint, visible: !document.hidden }).catch(() => {});
  const resync = () => sub && register(sub).catch(() => {});
  worker()
    .then((reg) => reg.pushManager.getSubscription())
    .then((s) => {
      if (!live) return;
      sub = s;
      // Tarayici aboneligi silmisse "acik" gorunup haber gelmemesin
      if (s) resync();
      else write(null);
    })
    .catch(() => {});
  document.addEventListener('visibilitychange', seen);
  i18n.on('languageChanged', resync);
  return () => {
    live = false;
    document.removeEventListener('visibilitychange', seen);
    i18n.off('languageChanged', resync);
  };
}

export interface PushTarget {
  game: string;
  roomId: string;
}
/** Bildirime dokununca: uygulama aciksa mesajla, kapaliysa adresteki ?masa=... ile gelir. */
export function onPushOpen(open: (t: PushTarget) => void): () => void {
  const ok = (game: unknown, roomId: unknown) => GAMES.includes(String(game)) && /^[0-9a-f-]{36}$/.test(String(roomId));
  const q = new URLSearchParams(location.search);
  const [game, roomId] = [q.get('oyun'), q.get('masa')];
  if (roomId) {
    history.replaceState(history.state, '', location.pathname + location.hash);
    if (ok(game, roomId)) open({ game: game!, roomId });
  }
  if (!('serviceWorker' in navigator)) return () => {};
  const on = (e: MessageEvent) => {
    if (e.data?.type === 'ludora-open' && ok(e.data.game, e.data.roomId)) open({ game: e.data.game, roomId: e.data.roomId });
  };
  navigator.serviceWorker.addEventListener('message', on);
  return () => navigator.serviceWorker.removeEventListener('message', on);
}
