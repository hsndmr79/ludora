// Gercek sunucuda: her oyun icin masa ac, 30 sn bekle, botlar otursun, oyun baslasin, bir hamle yap.
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = (n) => (readFileSync('.env', 'utf8').split(/\r?\n/).find((l) => l.startsWith(n + '=')) ?? '').slice(n.length + 1).trim();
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

const games = [
  { game: 'tavla', config: { matchLength: 3 } },
  { game: 'okey', config: { mode: 'canak' } },
  { game: 'okey101', config: { hands: 2, teams: true } },
];

const c = createClient(env('VITE_SUPABASE_URL'), env('VITE_SUPABASE_PUBLISHABLE_KEY'), { auth: { persistSession: false } });
const me = (await c.auth.signInAnonymously()).data.user;
const rooms = [];
for (const g of games) {
  const { roomId } = await call(c, 'create', { ...g, name: 'Bot Testi' });
  rooms.push({ ...g, roomId });
}
ok(rooms.length === 3, 'Tavla, Okey (canak) ve 101 (esli) masalari acildi');
console.log('  … 31 sn bekleniyor (botlar icin)');
await sleep(31000);

for (const r of rooms) {
  console.log(`[${r.game}]`);
  await call(c, 'tick', { roomId: r.roomId });
  await sleep(1500);
  const { data: room } = await c.from('rooms').select('status,seats').eq('id', r.roomId).single();
  const { data: seats } = await c.from('room_seats').select('seat,is_bot,user_id').eq('room_id', r.roomId);
  ok(room.status === 'playing', 'oyun basladi');
  ok(seats.filter((s) => s.is_bot).length === room.seats - 1, `${room.seats - 1} bot oturdu`);
  const mySeat = seats.find((s) => s.user_id === me.id).seat;
  // Sira bana gelene kadar bekle (botlar oynar), sonra tek bir hamle yap
  let acted = false;
  for (let k = 0; k < 90 && !acted; k++) {
    const { data: st } = await c.from('room_state').select('public,version').eq('room_id', r.roomId).single();
    const p = st.public;
    const myTurn = p.turn === mySeat && (p.phase === 'rolling' || p.phase === 'moving' || p.phase === 'draw' || p.phase === 'discard' || p.phase === 'play');
    if (!myTurn) {
      await call(c, 'tick', { roomId: r.roomId }).catch(() => {});
      await sleep(1500);
      continue;
    }
    let action;
    if (r.game === 'tavla') action = p.phase === 'rolling' ? { type: 'roll' } : null;
    else if (p.phase === 'draw') action = { type: 'draw', from: 'pile' };
    else {
      const { data: h } = await c.from('room_hands').select('hand').eq('room_id', r.roomId).single();
      action = { type: 'discard', tileId: h.hand.hand[h.hand.hand.length - 1].id };
    }
    if (!action) {
      await sleep(1500);
      continue;
    }
    await call(c, 'act', { roomId: r.roomId, action });
    acted = true;
    const { data: st2 } = await c.from('room_state').select('version').eq('room_id', r.roomId).single();
    ok(st2.version > st.version, `hamlem kabul edildi (${action.type})`);
  }
  ok(acted, 'sira bana geldi ve oynadim');
  await call(c, 'leave', { roomId: r.roomId });
}
console.log('Bitti.');
