// Gercek sunucuda uctan uca deneme: iki misafir oyuncu, Pisti masasi, guvenlik kontrolleri.
// Kullanim: node scripts/e2e-online.mjs   (anahtarlar ekrana yazdirilmaz)
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = (n) => (readFileSync('.env', 'utf8').split(/\r?\n/).find((l) => l.startsWith(n + '=')) ?? '').slice(n.length + 1).trim();
const URL = env('VITE_SUPABASE_URL');
const KEY = env('VITE_SUPABASE_PUBLISHABLE_KEY');
const mk = () => createClient(URL, KEY, { auth: { persistSession: false } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => console.log(c ? '  ✓' : '  ✗ HATA:', m);

async function call(c, op, payload) {
  const { data, error } = await c.functions.invoke('game', { body: { op, ...payload } });
  if (error) {
    let body = '';
    try {
      body = JSON.stringify(await error.context.json());
    } catch {}
    throw new Error(`${op}: ${error.message} ${body}`);
  }
  return data;
}

const a = mk();
const b = mk();
const ua = (await a.auth.signInAnonymously()).data.user;
const ub = (await b.auth.signInAnonymously()).data.user;
ok(ua && ub, 'iki misafir oyuncu giris yapti');

const { roomId } = await call(a, 'create', { game: 'pisti', name: 'Deneme A', config: { players: 2, target: 101 } });
ok(!!roomId, 'A masa acti');
const { data: list } = await b.from('rooms').select('id,status').eq('id', roomId);
ok(list?.length === 1 && list[0].status === 'waiting', 'B acik masayi listede goruyor');
await call(b, 'join', { roomId, name: 'Deneme B' });
await sleep(800);
const { data: room } = await a.from('rooms').select('status').eq('id', roomId).single();
ok(room.status === 'playing', 'B katildi, oyun basladi');

// Guvenlik
const { data: privA } = await a.from('room_private').select('*').eq('room_id', roomId);
ok(!privA || privA.length === 0, 'oyuncu gizli tam durumu (deste sirasi) OKUYAMIYOR');
const { data: handsSeenByA } = await a.from('room_hands').select('user_id').eq('room_id', roomId);
ok(handsSeenByA.length === 1 && handsSeenByA[0].user_id === ua.id, 'A sadece KENDI elini goruyor');
const upd = await a.from('rooms').update({ status: 'finished' }).eq('id', roomId).select();
ok(!upd.data || upd.data.length === 0, 'oyuncu masa kaydini DEGISTIREMIYOR');
const ins = await a.from('room_hands').upsert({ room_id: roomId, user_id: ua.id, hand: [] }).select();
ok(!!ins.error || !ins.data?.length, 'oyuncu kendi elini bile YAZAMIYOR');

// Karsilikli hamleler
const seatOf = {};
const { data: seats } = await a.from('room_seats').select('seat,user_id').eq('room_id', roomId);
for (const s of seats) seatOf[s.user_id] = s.seat;
let moves = 0;
let wrongTurnBlocked = false;
for (let k = 0; k < 6; k++) {
  const { data: st } = await a.from('room_state').select('public,version').eq('room_id', roomId).single();
  const turn = st.public.turn;
  const cur = seatOf[ua.id] === turn ? a : b;
  const other = cur === a ? b : a;
  const { data: h } = await cur.from('room_hands').select('hand').eq('room_id', roomId).single();
  if (k === 0) {
    const { data: oh } = await other.from('room_hands').select('hand').eq('room_id', roomId).single();
    try {
      await call(other, 'act', { roomId, action: { type: 'play', cardId: oh.hand[0].id } });
    } catch {
      wrongTurnBlocked = true;
    }
  }
  await call(cur, 'act', { roomId, action: { type: 'play', cardId: h.hand[0].id } });
  moves++;
  await sleep(300);
}
ok(wrongTurnBlocked, 'sirasi olmayan oyuncunun hamlesi REDDEDILDI');
const { data: st2 } = await a.from('room_state').select('public,version').eq('room_id', roomId).single();
ok(moves === 6 && st2.public.moves >= 6, `6 hamle oynandi (sunucu hamle sayisi: ${st2.public.moves}, surum ${st2.version})`);
const pubText = JSON.stringify(st2.public);
const { data: hb } = await b.from('room_hands').select('hand').eq('room_id', roomId).single();
ok(hb.hand.every((c) => !pubText.includes(`"id":"${c.id}"`)), 'B nin elindeki kartlar acik durumda GORUNMUYOR');

// Temizlik: ikisi de ayrilir (yerlerine bot gecer, eski masalar otomatik temizlenir)
await call(a, 'leave', { roomId });
await call(b, 'leave', { roomId });
console.log('Bitti.');
