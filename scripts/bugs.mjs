// Gelistirici araci: test donemi hata bildirimlerini okur ve durumunu gunceller.
// Kullanim:
//   node scripts/bugs.mjs                 -> yeni / karar bekleyen bildirimlerin ozeti (gruplu)
//   node scripts/bugs.mjs show 12         -> 12 numarali bildirimin tum ayrintisi (+ masa hamle gecmisi)
//   node scripts/bugs.mjs set 12 fixed "Kart sayaci duzeltildi"   (durum: new|fixing|fixed|needs_decision|duplicate|wontfix)
//   node scripts/bugs.mjs set 12,13,14 fixed "..."               (birden fazla)
//   node scripts/bugs.mjs since 2026-12-04T06:00                  -> o zamandan beri gelenler
// Gizli anahtar .env'den okunur, ekrana yazdirilmaz.
import { readFileSync } from 'node:fs';

const env = (n) => (readFileSync('.env', 'utf8').split(/\r?\n/).find((l) => l.startsWith(n + '=')) ?? '').slice(n.length + 1).trim();
const ref = new URL(env('VITE_SUPABASE_URL')).hostname.split('.')[0];
async function sql(query) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('SUPABASE_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${r.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const [cmd, a1, a2, ...rest] = process.argv.slice(2);

if (!cmd || cmd === 'since') {
  const where = cmd === 'since' ? `created_at >= ${q(a1)}` : `status in ('new','needs_decision','fixing')`;
  const rows = await sql(`
    select id, kind, category, status, screen, game, coalesce(note,'') note, created_at,
      coalesce(fingerprint, kind||':'||coalesce(category,'')||':'||coalesce(screen,'')) grp,
      coalesce(errors->-1->>'message','') err, device->>'ua' ua, user_id
    from bug_reports where ${where} order by created_at`);
  if (!rows.length) {
    console.log('Bildirim yok.');
    process.exit(0);
  }
  const groups = new Map();
  for (const r of rows) {
    const k = r.kind === 'manual' ? `manual:${r.id}` : r.grp;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  console.log(`${rows.length} bildirim, ${groups.size} grup:\n`);
  for (const [, g] of groups) {
    const r = g[0];
    const users = new Set(g.map((x) => x.user_id)).size;
    console.log(`#${g.map((x) => x.id).join(',')} [${r.kind}/${r.status}] ${r.category ?? ''} ekran=${r.screen ?? '-'} oyun=${r.game ?? '-'} ${g.length > 1 ? `(${g.length}x, ${users} kisi)` : ''}`);
    if (r.note) console.log(`   not: ${r.note}`);
    if (r.err) console.log(`   hata: ${r.err}`);
    console.log(`   ${r.created_at}  ${(r.ua ?? '').slice(0, 90)}`);
  }
} else if (cmd === 'show') {
  const [r] = await sql(`select * from bug_reports where id = ${Number(a1)}`);
  if (!r) throw new Error('yok');
  console.log(JSON.stringify(r, null, 2));
  if (r.room_id) {
    const moves = await sql(`select version, seat, by, action, created_at from room_moves where room_id = ${q(r.room_id)} order by version`);
    console.log(`\n--- masa hamle gecmisi (${moves.length}) ---`);
    for (const m of moves) console.log(m.version, m.by, m.seat ?? '', JSON.stringify(m.action).slice(0, m.by === 'start' ? 300 : 200));
  }
} else if (cmd === 'set') {
  const ids = String(a1).split(',').map(Number).filter(Boolean);
  const note = rest.length ? [a2, ...rest].slice(1).join(' ') : null;
  const status = a2;
  if (!['new', 'fixing', 'fixed', 'needs_decision', 'duplicate', 'wontfix'].includes(status)) throw new Error('durum gecersiz');
  await sql(`update bug_reports set status = ${q(status)}, resolution = coalesce(${note ? q(note) : 'null'}, resolution), updated_at = now() where id in (${ids.join(',')})`);
  console.log(`Guncellendi: ${ids.join(',')} -> ${status}${note ? ` (${note})` : ''}`);
} else {
  console.log('Komutlar: (bos) | show <id> | set <id[,id]> <durum> [aciklama] | since <zaman>');
}
