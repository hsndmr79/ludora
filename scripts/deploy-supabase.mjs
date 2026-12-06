// Ludora sunucu kurulumu: veritabani tablolari, misafir girisi ve "game" fonksiyonu.
// Kullanim:  node scripts/deploy-supabase.mjs
// Gerekenler (.env): VITE_SUPABASE_URL, SUPABASE_ACCESS_TOKEN (supabase.com/dashboard/account/tokens)
// Gizli anahtarlar ekrana YAZDIRILMAZ.
import { readFileSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';

function env(name) {
  const line = readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith(name + '='));
  return line ? line.slice(name.length + 1).trim().replace(/^["']|["']$/g, '') : '';
}

const token = env('SUPABASE_ACCESS_TOKEN');
const url = env('VITE_SUPABASE_URL');
const ref = url.replace(/^https:\/\//, '').split('.')[0];
if (!token) throw new Error('.env icinde SUPABASE_ACCESS_TOKEN yok');
if (!ref) throw new Error('.env icinde VITE_SUPABASE_URL yok');

const api = async (method, path, body) => {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
};

console.log('1/4 Veritabani tablolari kuruluyor...');
for (const f of readdirSync('supabase/migrations').sort()) {
  await api('POST', '/database/query', { query: readFileSync(`supabase/migrations/${f}`, 'utf8') });
  console.log('   ✓', f);
}

console.log('2/4 Misafir (anonim) girisi aciliyor...');
await api('PATCH', '/config/auth', { external_anonymous_users_enabled: true });
console.log('   ✓ acik');

console.log('3/4 Oyun kurallari paketleniyor...');
execSync('npm run build:server', { stdio: 'ignore' });
console.log('   ✓ supabase/functions/_shared/games.js');

console.log('4/4 "game" fonksiyonu yayinlaniyor...');
execSync(`npx --yes supabase@latest functions deploy game --project-ref ${ref} --no-verify-jwt --use-api --yes`, {
  stdio: 'inherit',
  env: { ...process.env, SUPABASE_ACCESS_TOKEN: token },
});
console.log('\nTamam ✓ Sunucu hazir. .env icinde VITE_ONLINE_ENABLED=1 yapip test edebilirsin.');
