// Telefona bildirim: abonelik islemleri ve gonderim (sira sende, masa daveti, turnuva maci).
// @ts-nocheck
import { cleanPushTexts, encryptPush, fillPushText, isPushEndpoint, makeVapidKeys, vapidHeader } from '../_shared/games.js';
import { admin, getConfig, HttpError } from './lib.ts';

const SUBJECT = 'https://ludora-rust.vercel.app';
/** Uygulama ekranda sayilmasi icin son sinyalin en fazla yasi (sinyal 60 sn'de bir gelir). */
const ACTIVE_MS = 100_000;
/** Ayni cihaza "sira sende" en fazla bu aralikla gider. */
const TURN_GAP_MS = 60_000;
const MAX_DEVICES = 5;

let keys: any = null;
/** Imza anahtari: ilk istekte uretilip saklanir; ayni anda iki istek gelirse ilk yazan gecerli olur. */
async function vapid() {
  if (keys) return keys;
  const read = async () => (await admin.from('push_keys').select('public_key,private_jwk').eq('id', 1).maybeSingle()).data;
  let row = await read();
  if (!row) {
    const k = await makeVapidKeys();
    await admin.from('push_keys').upsert({ id: 1, public_key: k.publicKey, private_jwk: k.privateJwk }, { onConflict: 'id', ignoreDuplicates: true });
    row = await read();
  }
  if (!row) throw new HttpError(503, 'push:off');
  keys = { publicKey: row.public_key, privateJwk: row.private_jwk };
  return keys;
}

async function send(sub: any, payload: unknown) {
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidHeader(sub.endpoint, await vapid(), SUBJECT, Date.now()), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '120', Urgency: 'high' },
    body: await encryptPush(JSON.stringify(payload), sub.p256dh, sub.auth),
    signal: AbortSignal.timeout(5000),
  });
  // Abonelik iptal edilmis: kaydi sil
  if (res.status === 404 || res.status === 410) await admin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  else if (!res.ok) console.error('push', res.status, (await res.text()).slice(0, 200));
}

/** Oyuncuya bildirim gonderir; uygulama herhangi bir cihazinda ekrandaysa gondermez. Hata oyunu bozmaz. */
async function deliver(userId: string, kind: 'turn' | 'invite' | 'match' | 'weekly', vars: { name?: string; game: string; mode?: string | null }, data: Record<string, unknown>) {
  try {
    if (!(await getConfig()).flags.push) return;
    const { data: subs } = await admin.from('push_subscriptions').select('*').eq('user_id', userId).limit(MAX_DEVICES);
    if (!subs?.length) return;
    const { data: p } = await admin.from('profiles').select('last_seen').eq('id', userId).single();
    if (subs.some((s) => s.visible) && Date.now() - new Date(p?.last_seen ?? 0).getTime() < ACTIVE_MS) return;
    const game = vars.game === 'okey' && vars.mode === 'canak' ? 'canak' : vars.game;
    await Promise.all(
      subs.map(async (s) => {
        if (kind === 'turn') {
          // Kosullu yazma: ayni anda iki hamle gelirse tek bildirim gider
          const old = new Date(Date.now() - TURN_GAP_MS).toISOString();
          const { data: ok } = await admin.from('push_subscriptions').update({ last_turn_at: new Date().toISOString() }).eq('endpoint', s.endpoint).or(`last_turn_at.is.null,last_turn_at.lt.${old}`).select('endpoint');
          if (!ok?.length) return;
        }
        const tpl = s.texts?.t?.[kind];
        if (!tpl) return;
        const body = fillPushText(tpl, { name: vars.name ?? '', game: s.texts?.g?.[game] ?? 'Ludora' });
        await send(s, { title: 'Ludora', body, tag: `${kind}:${data.roomId ?? ''}`, data: { ...data, kind, game } }).catch((e) => console.error('push', String(e)));
      }),
    );
  } catch (e) {
    console.error('push', String(e));
  }
}

/** Arka planda gonder: oyuncunun yaniti bildirimi beklemesin. */
export function notify(...args: Parameters<typeof deliver>) {
  const job = deliver(...args);
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(job);
}

export const PUSH_OPS = {
  async pushKey() {
    if (!(await getConfig()).flags.push) return { key: null };
    return { key: (await vapid()).publicKey };
  },

  /** Cihazi kaydeder (ya da dil degisince yazilarini yeniler). */
  async pushSubscribe(user, _p, body) {
    const s = body.sub ?? {};
    if (!isPushEndpoint(s.endpoint) || !/^[\w-]{80,100}$/.test(String(s.p256dh)) || !/^[\w-]{16,40}$/.test(String(s.auth))) throw new HttpError(422, 'push:sub');
    const { error } = await admin.from('push_subscriptions').upsert({ endpoint: s.endpoint, user_id: user.id, p256dh: s.p256dh, auth: s.auth, texts: cleanPushTexts(body.texts), visible: true });
    if (error) throw new HttpError(500, 'push:save');
    // Eski cihazlar: en yeni 5 kayit kalir
    const { data: all } = await admin.from('push_subscriptions').select('endpoint').eq('user_id', user.id).order('created_at', { ascending: false });
    const extra = (all ?? []).slice(MAX_DEVICES).map((x) => x.endpoint).filter((e) => e !== s.endpoint);
    if (extra.length) await admin.from('push_subscriptions').delete().in('endpoint', extra);
    return { ok: true };
  },

  async pushUnsubscribe(user, _p, body) {
    await admin.from('push_subscriptions').delete().eq('user_id', user.id).eq('endpoint', String(body.endpoint ?? ''));
    return { ok: true };
  },

  /** Uygulama ekrana geldi / arka plana gecti. */
  async pushVisible(user, _p, body) {
    await admin.from('push_subscriptions').update({ visible: !!body.visible }).eq('user_id', user.id).eq('endpoint', String(body.endpoint ?? ''));
    return { ok: true };
  },
};
