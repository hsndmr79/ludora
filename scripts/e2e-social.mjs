// Gercek sunucuda sosyal sistem denemesi: sohbet, kufur filtresi, arkadaslik, ozel mesaj, engelleme, sikayet, mesaj kutusu, gorevler, siralama.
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

const a = mk(), b = mk();
const ua = (await a.auth.signInAnonymously()).data.user;
const ub = (await b.auth.signInAnonymously()).data.user;
await call(a, 'me', { tz: -180 });
await call(b, 'me', { tz: -180 });

// Sohbet
const c1 = await call(a, 'chatSend', { channel: 'lobby', text: 'merhaba siktir herkese' });
ok(c1.id && c1.masked, 'lobi sohbeti gonderildi, kufur kapatildi');
const { data: m } = await b.from('chat_messages').select('body').eq('id', c1.id).single();
ok(m && !m.body.includes('siktir'), `B mesaji filtreli goruyor ("${m?.body}")`);
// Hiz siniri 1,2 sn; sunucu uzakta oldugu icin ardisik iki istek bu sureyi asabiliyor, o yuzden ayni anda gonderilir.
const burst = await Promise.all([1, 2, 3].map((i) => call(a, 'chatSend', { channel: 'lobby', text: `tekrar ${i}` })));
ok(burst.some((r) => r.error === 'chat:slow') || burst.filter((r) => r.id).length <= 2, 'cok hizli mesajlar sinirlandi');
const c3 = await call(a, 'chatSend', { channel: 'room:00000000-0000-0000-0000-000000000000', text: 'selam' });
ok(c3.error === 'chat:channel', 'oturmadigi masanin sohbetine yazamadi');
const ins = await a.from('chat_messages').insert({ channel: 'lobby', name: 'x', body: 'hile' }).select();
ok(!!ins.error || !ins.data?.length, 'istemci sohbete dogrudan yazamiyor');

// Arkadaslik + ozel mesaj
const d0 = await call(a, 'dmSend', { userId: ub.id, text: 'selam' });
ok(d0.error === 'dm:notfriends', 'arkadas olmayana mesaj gonderilemedi');
const f1 = await call(a, 'friendRequest', { userId: ub.id });
ok(f1.status === 'sent', 'arkadaslik istegi gitti');
const fl = await call(b, 'friendsList');
ok(fl.incoming?.some((x) => x.id === ua.id), 'B gelen istegi goruyor');
const f2 = await call(b, 'friendRespond', { userId: ua.id, accept: true });
ok(f2.status === 'friends', 'B kabul etti, arkadas oldular');
await sleep(900);
const d1 = await call(a, 'dmSend', { userId: ub.id, text: 'nasilsin?' });
ok(!!d1.id, 'arkadasa ozel mesaj gitti');
const { data: dms } = await b.from('dm_messages').select('body,read_at').eq('from_id', ua.id);
ok(dms?.length === 1 && dms[0].body === 'nasilsin?' && !dms[0].read_at, 'B mesaji okunmamis olarak goruyor');
await call(b, 'dmRead', { userId: ua.id });
const { data: dms2 } = await a.from('dm_messages').select('read_at').eq('to_id', ub.id);
ok(!!dms2?.[0]?.read_at, 'okundu bilgisi A tarafinda gorunuyor');
const card = await call(b, 'profileCard', { userId: ua.id });
ok(card.relation === 'friends' && card.card?.level >= 1, 'profil karti: arkadas, seviye gorunuyor');

// Sikayet + engelleme
const r1 = await call(b, 'report', { userId: ua.id, category: 'insult', note: 'kufur etti', context: 'lobby' });
ok(r1.ok, 'sikayet alindi');
const { data: rep } = await b.from('reports').select('id');
ok(!rep?.length, 'sikayetler oyunculara GORUNMUYOR');
const bl = await call(b, 'block', { userId: ua.id });
ok(bl.status === 'blocked', 'B, A yi engelledi');
const d2 = await call(a, 'dmSend', { userId: ub.id, text: 'hey' });
ok(!!d2.error, `engellenen mesaj atamiyor (${d2.error})`);
const f3 = await call(a, 'friendRequest', { userId: ub.id });
ok(f3.error === 'friend:blocked', 'engellenen arkadaslik istegi gonderemiyor');
const card2 = await call(a, 'profileCard', { userId: ub.id });
ok(card2.card?.limited, 'engellenen, profil ayrintilarini goremiyor');
const g1 = await call(a, 'sendGift', { to: ub.id, gift: 'tea' });
ok(!!g1.error, `engellenen hediye gonderemiyor (${g1.error})`);
// Masa: engelli kisiler ayni masaya oturamaz
const room = await call(b, 'create', { game: 'tavla', name: 'B', salon: 'acemi', stake: 100, config: { matchLength: 3 } });
const j = await call(a, 'join', { roomId: room.roomId, name: 'A' });
ok(j.error === 'room:blocked', 'engelli oyuncu ayni masaya oturamadi');
await call(b, 'leave', { roomId: room.roomId });
await call(b, 'unblock', { userId: ua.id });

// Gorevler, siralama, ayarlar
const tk = await call(a, 'tasks');
ok(tk.tasks?.ids?.length === 3, `gunluk 3 gorev (${tk.tasks?.ids?.join(', ')})`);
const ct = await call(a, 'claimTask', { index: 0 });
ok(ct.error === 'task:notdone', 'bitmemis gorevin odulu alinamadi');
const lb = await call(a, 'leaderboard', { game: 'pisti', kind: 'season' });
ok(Array.isArray(lb.list) && lb.endsIn > 0, 'sezon siralamasi ve geri sayim geliyor');
const st = await call(a, 'setSettings', { privacy: { hideOnline: true, friendReq: 'none' }, realName: 'Deneme Kişi', birthday: '01-15' });
ok(st.profile?.privacy?.hideOnline && st.profile.birthday === '01-15', 'gizlilik ve dogum gunu kaydedildi');
const st2 = await call(a, 'setSettings', { birthday: '02-20' });
ok(st2.error === 'birthday:locked', 'dogum gunu bir kez girilir, sonra degismez');
const gf = await call(a, 'sendGift', { to: ub.id, gift: 'tea' });
ok(gf.error === 'gems', 'elmasi olmayan hediye gonderemedi');
const ad = await call(a, 'adStatus');
ok(ad.limit === 20 && ad.reward === 200, 'reklam ayarlari: gunde 20, 200 cip');
const sp = await call(a, 'support', { topic: 'bug', text: 'Deneme destek talebi' });
ok(!!sp.id, 'destek talebi olusturuldu');

console.log(fails ? `\n${fails} HATA` : '\nTUMU GECTI');
process.exit(fails ? 1 : 0);
