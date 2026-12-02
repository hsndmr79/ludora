// Gercek sunucuda: kulup, turnuva, hediye (elmas), VIP, kozmetik, izleyici, hizli oyun, yonetici paneli.
// Test icin elmas ve yonetici yetkisi SQL ile verilir (sadece deneme hesaplarina).
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = (n) => (readFileSync('.env', 'utf8').split(/\r?\n/).find((l) => l.startsWith(n + '=')) ?? '').slice(n.length + 1).trim();
const ref = new URL(env('VITE_SUPABASE_URL')).hostname.split('.')[0];
const mk = () => createClient(env('VITE_SUPABASE_URL'), env('VITE_SUPABASE_PUBLISHABLE_KEY'), { auth: { persistSession: false } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => (c ? console.log('  ✓', m) : (fails++, console.log('  ✗ HATA:', m)));
async function sql(q) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${env('SUPABASE_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q }) });
  return r.json();
}
async function call(c, op, payload = {}) {
  const { data, error } = await c.functions.invoke('game', { body: { op, ...payload } });
  if (error) {
    let body = {};
    try { body = await error.context.json(); } catch {}
    return { error: body.error ?? error.message, status: error.context?.status };
  }
  return data;
}

const cl = [mk(), mk(), mk(), mk()];
const us = [];
for (const c of cl) us.push((await c.auth.signInAnonymously()).data.user);
for (const c of cl) await call(c, 'me', { tz: -180 });
const [a, b, c3, d] = cl;
await sql(`update public.profiles set gems = 1000 where id in ('${us[0].id}','${us[1].id}');`);

// Kulup
const club = await call(a, 'clubCreate', { name: 'Test' + Math.random().toString(36).slice(2, 7), emblem: 'crown', description: 'Deneme kulubu' });
ok(!!club.club?.id, 'kulup kuruldu (200 elmas)');
const j = await call(b, 'clubJoin', { clubId: club.club.id });
ok(j.status === 'joined', 'B kulube katildi');
const info = await call(b, 'clubInfo', {});
ok(info.members?.length === 2 && info.myRole === 'member', 'kulup bilgisi: 2 uye');
const cm = await call(b, 'chatSend', { channel: `club:${club.club.id}`, text: 'kulup selam' });
ok(!!cm.id, 'kulup sohbetine yazildi');
const cm2 = await call(c3, 'chatSend', { channel: `club:${club.club.id}`, text: 'ben de' });
ok(cm2.error === 'chat:channel', 'uye olmayan kulup sohbetine yazamadi');
const { data: seen } = await c3.from('chat_messages').select('id').eq('channel', `club:${club.club.id}`);
ok(!seen?.length, 'uye olmayan kulup sohbetini GOREMIYOR');

// Hediye, VIP, kozmetik
const g = await call(a, 'sendGift', { to: us[1].id, gift: 'rose' });
ok(g.profile?.gems === 790, `hediye gonderildi, elmas 800 -> ${g.profile?.gems}`);
const g2 = await call(a, 'sendGift', { to: us[1].id, gift: 'tea' });
ok(g2.error === 'gift:slow', 'ayni kisiye 10 sn icinde ikinci hediye engellendi');
const { data: bp } = await b.from('wallet_ledger').select('gems').eq('reason', 'gift');
ok(!bp?.length, 'aliciya elmas/cip gecmedi (transfer yok)');
const v = await call(a, 'buyVip', { plan: 'week' });
ok(v.profile?.vip && v.profile.gems === 690, 'haftalik VIP alindi (100 elmas)');
const cs = await call(a, 'buyCosmetic', { id: 'table:navy' });
ok(cs.profile?.inventory?.some((i) => i.id === 'table:navy'), 'masa temasi alindi');
const eq = await call(a, 'equip', { slot: 'table', id: 'table:navy' });
ok(eq.profile?.inventory && !eq.error, 'masa temasi kuşanildi');
const eq2 = await call(b, 'equip', { slot: 'table', id: 'table:wood' });
ok(eq2.error === 'notOwned', 'sahip olunmayan tema kusanilamadi');

// Turnuva (4 kisilik Pisti eleme)
const t = await call(a, 'tournamentCreate', { name: 'Deneme Kupasi', game: 'pisti', size: 4 });
ok(!!t.tournament?.id, 'turnuva acildi');
for (const c of cl) await call(c, 'tournamentJoin', { tournamentId: t.tournament.id });
await sleep(1500);
const { data: tt } = await a.from('tournaments').select('status,bracket').eq('id', t.tournament.id).single();
ok(tt.status === 'running' && tt.bracket[0].matches.length === 2 && tt.bracket[0].matches.every((m) => m.roomId), 'turnuva doldu, 2 eslesme masasi acildi');

// Izleyici + hizli oyun
const live = await call(c3, 'liveTables', {});
ok(Array.isArray(live.list), 'canli masalar listesi geliyor');
const room1 = tt.bracket[0].matches[0].roomId;
const notIn = cl.find((c, i) => !tt.bracket[0].matches[0].players.includes(us[i].id));
const sp = await call(notIn, 'spectate', { roomId: room1 });
ok(sp.ok, 'baska masayi izleyici olarak acti');
const spH = await call(notIn, 'spectate', { roomId: room1, handOf: tt.bracket[0].matches[0].players[0] });
ok(!!spH.error, `turnuvada el izleme kapali (${spH.error})`);
const qm = await call(d, 'quickMatch', { game: 'tavla', salon: 'acemi' });
ok(qm.create || qm.join || qm.roomId, 'hizli oyun cevap verdi');

// Yonetici
const na = await call(b, 'adminStats', {});
ok(na.error === 'admin only', 'yonetici olmayan panele giremedi');
await sql(`update public.profiles set role = 'admin' where id = '${us[0].id}';`);
const st = await call(a, 'adminStats', { days: 7 });
ok(st.stats?.players?.total > 0, `yonetici istatistikleri geliyor (toplam oyuncu ${st.stats?.players?.total})`);
const cf = await call(a, 'adminApplyProposal', { path: 'economy.adReward', to: 250, reason: 'test' });
ok(cf.config?.economy?.adReward === 250, 'ayar degistirildi (reklam odulu 250)');
const hist = await call(a, 'adminConfig');
const last = hist.history?.[0];
const rv = await call(a, 'adminConfigRevert', { id: last.id });
ok(rv.config?.economy?.adReward === 200, 'degisiklik geri alindi (200)');
const rp = await call(a, 'adminReports', { status: 'open' });
ok(Array.isArray(rp.list), `acik sikayetler listesi (${rp.list?.length})`);
const tk = await call(a, 'adminTickets', {});
ok(Array.isArray(tk.list), 'destek talepleri listesi');

// Temizlik: turnuva masalarindan cik, kulubu dagit, deneme yoneticisini geri al
for (const c of cl) for (const m of tt.bracket[0].matches) await call(c, 'leave', { roomId: m.roomId });
await call(b, 'clubLeave');
await call(a, 'clubLeave');
await sql(`update public.profiles set role = 'user' where id = '${us[0].id}'; update public.tournaments set status = 'cancelled' where id = '${t.tournament.id}';`);
console.log(fails ? `\n${fails} HATA` : '\nTUMU GECTI');
process.exit(fails ? 1 : 0);
