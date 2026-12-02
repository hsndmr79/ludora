// Bir hesabi yonetici yapar (test icin; canlida yoneticilik Pi kullanici adiyla ADMIN_PI_USERNAMES uzerinden verilir).
// Kullanim: node scripts/make-admin.mjs <kullanici-id veya takma-ad>
import { readFileSync } from 'node:fs';
const env = (n) => (readFileSync('.env', 'utf8').split(/\r?\n/).find((l) => l.startsWith(n + '=')) ?? '').slice(n.length + 1).trim();
const ref = new URL(env('VITE_SUPABASE_URL')).hostname.split('.')[0];
const who = (process.argv[2] ?? '').replace(/'/g, "''");
if (!who) {
  console.log('Kullanim: node scripts/make-admin.mjs <kullanici-id veya takma-ad>');
  process.exit(1);
}
const where = /^[0-9a-f-]{36}$/.test(who) ? `id = '${who}'` : `lower(nickname) = lower('${who}')`;
const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${env('SUPABASE_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: `update public.profiles set role = 'admin' where ${where} returning id, nickname;` }),
});
console.log(r.status, await r.text());
