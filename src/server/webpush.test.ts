import { describe, expect, it } from 'vitest';
import { b64u, cleanPushTexts, encryptPush, fillPushText, isPushEndpoint, makeVapidKeys, unb64u, vapidHeader } from './webpush';

describe('Web Push', () => {
  it('RFC 8291 ek A ornegini birebir uretir', async () => {
    const pub = unb64u('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
    const jwk = { kty: 'EC', crv: 'P-256', x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33)) };
    const alg = { name: 'ECDH', namedCurve: 'P-256' };
    const keys = {
      publicKey: await crypto.subtle.importKey('jwk', jwk, alg, true, []),
      privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, alg, true, ['deriveBits']),
    };
    const out = await encryptPush(
      'When I grow up, I want to be a watermelon',
      'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
      'BTBZMqHH6r4Tts7J_aSIgg',
      { keys, salt: unb64u('DGv6ra1nlYgDCS1FRnbzlw') },
    );
    expect(b64u(out)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });

  it('VAPID imzasi acik anahtarla dogrulanir', async () => {
    const k = await makeVapidKeys();
    const h = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', k, 'https://ludora.test', 1_700_000_000_000);
    const [, jwt, pub] = /^vapid t=([^,]+), k=(.+)$/.exec(h)!;
    const [a, b, sig] = jwt.split('.');
    expect(JSON.parse(new TextDecoder().decode(unb64u(b))).aud).toBe('https://fcm.googleapis.com');
    const key = await crypto.subtle.importKey('raw', unb64u(pub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(sig), new TextEncoder().encode(`${a}.${b}`))).toBe(true);
  });

  it('sadece bilinen bildirim sunuculari kabul edilir', () => {
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/x')).toBe(true);
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(isPushEndpoint('https://web.push.apple.com/x')).toBe(true);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/x', 'https://evilpush.apple.com.test/', 'https://notpush.apple.com/x', 'https://169.254.169.254/', 'https://fcm.googleapis.com:8443/x', 5, null]) expect(isPushEndpoint(bad)).toBe(false);
  });

  it('yazilar kisaltilir, yer tutucular dolar', () => {
    const c = cleanPushTexts({ t: { turn: 'x'.repeat(500), hack: 'no' }, g: { okey: 'Okey', 'KOTU KOD': 'x' } });
    expect(c.t.turn).toHaveLength(160);
    expect(Object.keys(c.t)).toEqual(['turn']);
    expect(c.g).toEqual({ okey: 'Okey' });
    expect(fillPushText('{name} seni {game} masasına çağırıyor', { name: 'Ali', game: 'Okey' })).toBe('Ali seni Okey masasına çağırıyor');
  });
});
