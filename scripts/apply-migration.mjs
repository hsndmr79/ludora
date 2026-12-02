// Tek bir SQL gocunu Supabase'e uygular. Kullanim: node scripts/apply-migration.mjs supabase/migrations/0005_social.sql
import { readFileSync } from 'node:fs';
const env = (n) => (readFileSync('.env', 'utf8').split(/\r?\n/).find((l) => l.startsWith(n + '=')) ?? '').slice(n.length + 1).trim();
const ref = new URL(env('VITE_SUPABASE_URL')).hostname.split('.')[0];
for (const f of process.argv.slice(2)) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('SUPABASE_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: readFileSync(f, 'utf8') }),
  });
  console.log(f, r.status, r.ok ? 'UYGULANDI' : (await r.text()).slice(0, 500));
  if (!r.ok) process.exit(1);
}
