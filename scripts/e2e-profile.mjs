// Gercek sunucuda profil / cuzdan / gunluk odul denemesi.
// Kullanim: node scripts/e2e-profile.mjs   (anahtarlar ekrana yazdirilmaz)
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = (n) => (readFileSync('.env', 'utf8').split(/\r?\n/).find((l) => l.startsWith(n + '=')) ?? '').slice(n.length + 1).trim();
const mk = () => createClient(env('VITE_SUPABASE_URL'), env('VITE_SUPABASE_PUBLISHABLE_KEY'), { auth: { persistSession: false } });
let fails = 0;
const ok = (c, m) => (c ? console.log('  ✓', m) : (fails++, console.log('  ✗ HATA:', m)));

async function call(c, op, payload = {}) {
  const { data, error } = await c.functions.invoke('game', { body: { op, ...payload } });
  if (error) {
    let body = {};
    try { body = await error.context.json(); } catch {}
    return { error: body.error ?? error.message, status: error.context?.status };
  }
  return data;
}

const a = mk(), b = mk();
await a.auth.signInAnonymously();
await b.auth.signInAnonymously();
const me = await call(a, 'me', { tz: -180 });
ok(me.profile?.chips === 5000, `yeni oyuncu 5000 cip ile basladi (${me.profile?.chips})`);
ok(me.daily?.canClaim === true, 'gunluk odul alinabilir');
const c1 = await call(a, 'claimDaily', { tz: -180 });
ok(c1.reward && c1.profile.chips > 5000, `gunluk odul alindi (+${c1.reward?.chips}) -> ${c1.profile?.chips}`);
const c2 = await call(a, 'claimDaily', { tz: -180 });
ok(!!c2.error, `ayni gun ikinci kez alinamadi (${c2.status} ${c2.error})`);
const me2 = await call(a, 'me', { tz: -180 });
ok(me2.daily.canClaim === false && me2.profile.chips === c1.profile.chips, 'bakiye dogru, tekrar alinamaz');

const nick = 'Tst' + Math.random().toString(36).slice(2, 8);
const s1 = await call(a, 'setProfile', { nickname: nick, avatar: 'f3' });
ok(s1.profile?.nickname === nick && s1.profile.avatar === 'f3', 'takma ad ve avatar kaydedildi');
const s2 = await call(b, 'setProfile', { nickname: nick.toUpperCase() });
ok(!!s2.error && /taken/.test(s2.error), `ayni takma ad baskasina verilmedi (${s2.error})`);
const s3 = await call(b, 'setProfile', { nickname: 'ab' });
ok(!!s3.error, `cok kisa takma ad reddedildi (${s3.error})`);
const s4 = await call(b, 'setProfile', { avatar: 'zz9' });
ok(!!s4.error, `gecersiz avatar reddedildi (${s4.error})`);

// Guvenlik: istemci cipi kendisi degistiremez
const uid = (await a.auth.getUser()).data.user.id;
await a.from('profiles').update({ chips: 999999 }).eq('id', uid);
const me3 = await call(a, 'me', { tz: -180 });
ok(me3.profile.chips === c1.profile.chips, 'istemci cip bakiyesini degistiremiyor');
const { data: led, error: le } = await a.from('wallet_ledger').select('reason,chips');
ok(!le && led.length >= 2, `cuzdan hareketleri gorunuyor (${led?.map((l) => l.reason).join(', ')})`);
const { data: ledB } = await b.from('wallet_ledger').select('user_id');
ok(!ledB?.some((l) => l.user_id === uid), 'baskasinin cuzdan hareketleri gorunmuyor');

console.log(fails ? `\n${fails} HATA` : '\nTUMU GECTI');
process.exit(fails ? 1 : 0);
