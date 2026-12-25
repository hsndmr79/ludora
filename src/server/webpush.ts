// Telefona bildirim (Web Push): VAPID imzasi (RFC 8292) ve mesaj sifreleme (RFC 8291, aes128gcm).
// Dis kutuphane yok; WebCrypto hem Supabase Edge Function'da (Deno) hem testlerde (Node) vardir.

type Bytes = Uint8Array<ArrayBuffer>;
const enc = new TextEncoder();

export const b64u = (b: ArrayBuffer | Uint8Array): string => {
  let s = '';
  for (const x of new Uint8Array(b as ArrayBuffer)) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const concat = (...parts: Uint8Array[]): Bytes => {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
};

export interface VapidKeys {
  /** Sikistirilmamis P-256 acik anahtar (65 bayt, base64url): tarayici aboneliginde kullanilir. */
  publicKey: string;
  /** Gizli anahtar (JWK): sadece sunucuda durur. */
  privateJwk: JsonWebKey;
}

export async function makeVapidKeys(): Promise<VapidKeys> {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { publicKey: b64u(await crypto.subtle.exportKey('raw', k.publicKey)), privateJwk: await crypto.subtle.exportKey('jwk', k.privateKey) };
}

export async function vapidHeader(endpoint: string, keys: VapidKeys, subject: string, nowMs: number): Promise<string> {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(nowMs / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.publicKey}`;
}

async function hkdf(salt: Bytes, ikm: Bytes, info: Uint8Array, len: number): Promise<Bytes> {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: info as Bytes }, k, len * 8));
}

/** Mesaji abonenin anahtarlariyla sifreler. test: RFC ornegini tekrar uretebilmek icin sabit anahtar/tuz. */
export async function encryptPush(text: string, p256dh: string, auth: string, test?: { keys: CryptoKeyPair; salt: Bytes }): Promise<Bytes> {
  const ua = unb64u(p256dh);
  const eph = test?.keys ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const salt = test?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const ikm = await hkdf(unb64u(auth), secret, concat(enc.encode('WebPush: info\0'), ua, as), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(text), new Uint8Array([2]))));
  // Baslik: tuz (16) + kayit boyu (4) + anahtar uzunlugu (1) + gonderen acik anahtari (65)
  return concat(salt, new Uint8Array([0, 0, 16, 0, as.length]), as, data);
}

/** Sadece bilinen bildirim sunucularina istek gonderilir (istemcinin yazdigi rastgele adrese degil). */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^[a-z0-9.-]+\.push\.services\.mozilla\.com$/, /^[a-z0-9.-]+\.notify\.windows\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/];
export function isPushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length > 1000) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

/** Bildirim yazilari: istemci kendi dilinde gonderir ({name}, {game} yer tutuculari), sunucu doldurur. */
export const PUSH_TEXTS = ['turn', 'invite', 'match', 'weekly'] as const;
export type PushKind = (typeof PUSH_TEXTS)[number];
export function cleanPushTexts(raw: unknown): { t: Partial<Record<PushKind, string>>; g: Record<string, string> } {
  const r = (raw ?? {}) as { t?: Record<string, unknown>; g?: Record<string, unknown> };
  const t: Partial<Record<PushKind, string>> = {};
  for (const k of PUSH_TEXTS) if (typeof r.t?.[k] === 'string') t[k] = (r.t[k] as string).slice(0, 160);
  const g: Record<string, string> = {};
  for (const [k, v] of Object.entries(r.g ?? {}).slice(0, 12)) if (/^[a-z0-9]{2,12}$/.test(k) && typeof v === 'string') g[k] = v.slice(0, 40);
  return { t, g };
}
export const fillPushText = (tpl: string, v: Record<string, string>) => tpl.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
