// Gercek sunucuda salon / giris cipi / odeme denemesi (Pisti, iki misafir, sonuna kadar oynanir).
// Kullanim: node scripts/e2e-salon.mjs   (birkac dakika surer; anahtarlar yazdirilmaz)
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = (n) => (readFileSync('.env', 'utf8').split(/\r?\n/).find((l) => l.startsWith(n + '=')) ?? '').slice(n.length + 1).trim();
const mk = () => createClient(env('VITE_SUPABASE_URL'), env('VITE_SUPABASE_PUBLISHABLE_KEY'), { auth: { persistSession: false } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
const chips = async (c) => (await call(c, 'me', { tz: 0 })).profile;

const a = mk(), b = mk();
const ua = (await a.auth.signInAnonymously()).data.user;
const ub = (await b.auth.signInAnonymously()).data.user;
await chips(a); await chips(b);

const u1 = await call(a, 'create', { game: 'pisti', name: 'A', salon: 'orta', stake: 1000, config: { players: 2, target: 101 } });
ok(u1.error === 'salon:level', `yeni oyuncu Orta salonuna giremedi (${u1.error})`);
const v1 = await call(a, 'create', { game: 'pisti', name: 'A', salon: 'acemi', stake: 500000, config: { players: 2, target: 101 } });
ok(!v1.error, 'salon araligi disindaki giris istegi araliga oturtuldu');
if (v1.roomId) {
  const { data: rv } = await a.from('rooms').select('stake').eq('id', v1.roomId).single();
  ok(rv.stake === 500, `giris 500'e indirildi (${rv.stake})`);
  await call(a, 'leave', { roomId: v1.roomId });
}

const cr = await call(a, 'create', { game: 'pisti', name: 'A', salon: 'acemi', stake: 100, config: { players: 2, target: 101 } });
if (!cr.roomId) console.log('  masa acilamadi:', JSON.stringify(cr));
const { roomId } = cr;
const { data: r0 } = await b.from('rooms').select('salon,stake').eq('id', roomId).single();
ok(r0.salon === 'acemi' && r0.stake === 100, 'Acemi masasi acildi, giris 100 cip');
ok((await chips(a)).chips === 5000, 'masa acmak cip dusmedi (oyun baslamadan)');
await call(b, 'join', { roomId, name: 'B' });
await sleep(800);
ok((await chips(a)).chips === 4900 && (await chips(b)).chips === 4900, 'oyun basladi: ikisinden de 100 cip dusuldu');

const seatOf = {};
for (const s of (await a.from('room_seats').select('seat,user_id').eq('room_id', roomId)).data) seatOf[s.user_id] = s.seat;
let moves = 0;
const t0 = Date.now();
while (Date.now() - t0 < 600_000) {
  const { data: room } = await a.from('rooms').select('status').eq('id', roomId).single();
  if (room.status === 'finished') break;
  const { data: st } = await a.from('room_state').select('public').eq('room_id', roomId).single();
  const pub = st.public;
  if (pub.phase !== 'playing') {
    await sleep(1500);
    await call(a, 'tick', { roomId });
    continue;
  }
  const cur = seatOf[ua.id] === pub.turn ? a : b;
  const { data: h } = await cur.from('room_hands').select('hand').eq('room_id', roomId).single();
  if (!h?.hand?.length) { await sleep(300); continue; }
  const r = await call(cur, 'act', { roomId, action: { type: 'play', cardId: h.hand[0].id } });
  if (!r.error) moves++;
  if (moves % 48 === 0) process.stdout.write(`    ${moves} hamle...\n`);
}
await sleep(1000);
const { data: fin } = await a.from('rooms').select('status,result,settled').eq('id', roomId).single();
ok(fin.status === 'finished' && fin.settled, `oyun bitti (${moves} hamle)`);
ok(fin.result?.pot === 200 && fin.result?.rake === 20 && fin.result?.prize === 180, `pot 200, kasa 20, odul 180 (${JSON.stringify(fin.result)})`);
const pa = await chips(a), pb = await chips(b);
const winA = fin.result.winners.includes(seatOf[ua.id]);
const [w, l] = winA ? [pa, pb] : [pb, pa];
ok(w.chips === 5080 && l.chips === 4900, `kazanan 5080, kaybeden 4900 (${w.chips} / ${l.chips})`);
ok(w.xp === 35 && l.xp === 10, `XP: kazanan 35, kaybeden 10 (${w.xp} / ${l.xp})`);
ok(w.stats?.pisti?.won === 1 && l.stats?.pisti?.played === 1, 'istatistik yazildi');
await call(a, 'tick', { roomId });
ok((await chips(a)).chips === pa.chips, 'odeme yalnizca bir kez yapildi');

console.log(fails ? `\n${fails} HATA` : '\nTUMU GECTI');
process.exit(fails ? 1 : 0);
