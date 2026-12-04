// Gercek sunucuda hata bildirimi denemesi: test modu, 🐞 bildirimi, otomatik hata (tekrar engeli), kendi bildirimlerini gorme, gizlilik.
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
await call(b, 'me', { tz: -180 });
ok(me.flags?.testMode === true, 'test modu acik (🐞 gorunur)');

const r1 = await call(a, 'bugReport', {
  kind: 'manual', category: 'kural', note: '[E2E DENEME] kart yanlis yere gitti', screen: 'pisti', game: 'pisti',
  context: { mode: 'bot', state: { ornek: 1 } }, breadcrumbs: [{ t: 1, k: 'tap', m: 'Kart' }], errors: [], device: { ua: 'e2e' }, appVersion: 'e2e',
});
ok(typeof r1.id === 'number', `🐞 bildirimi kaydedildi (#${r1.id})`);

const auto = { kind: 'auto', fingerprint: 'client:e2e-test', errors: [{ message: '[E2E DENEME] x is undefined' }], screen: 'home', device: { ua: 'e2e' } };
const r2 = await call(a, 'bugReport', auto);
const r3 = await call(a, 'bugReport', auto);
ok(r2.id && r3.dup && r3.id === r2.id, 'ayni otomatik hata 10 dk icinde tekrar kaydedilmedi');

const big = await call(a, 'bugReport', { kind: 'manual', category: 'olmayan', note: 'x'.repeat(5000), context: { s: 'y'.repeat(200_000) } });
ok(big.id, 'cok buyuk / hatali alanlar kirpilarak kabul edildi');

const mine = await call(a, 'myReports');
ok(mine.reports?.length >= 3 && mine.reports.every((r) => r.kind !== 'server'), `kendi bildirimlerini goruyor (${mine.reports?.length})`);
const other = await call(b, 'myReports');
ok(Array.isArray(other.reports) && other.reports.length === 0, 'baskasinin bildirimlerini goremiyor');
const direct = await a.from('bug_reports').select('id').limit(1);
ok(!!direct.error || !direct.data?.length, 'tabloyu dogrudan okuyamiyor');
const moves = await a.from('room_moves').select('id').limit(1);
ok(!!moves.error || !moves.data?.length, 'hamle gecmisini dogrudan okuyamiyor');

console.log(fails ? `\n${fails} HATA` : '\nHepsi tamam ✓');
console.log(`DENEME_IDS=${[r1.id, r2.id, big.id].join(',')}`);
process.exit(fails ? 1 : 0);
