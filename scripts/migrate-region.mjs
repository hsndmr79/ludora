// Ludora sunucusunu baska bir Supabase projesine (bolgeye) tasir.
// Kullanim:
//   node scripts/migrate-region.mjs setup <yeniRef>          -> tablolar, ayarlar, oyun fonksiyonu
//   node scripts/migrate-region.mjs copy  <eskiRef> <yeniRef> -> veriler (hesaplar, oturumlar, profiller...), avatar dosyalari
// Gerekenler (.env): SUPABASE_ACCESS_TOKEN. Gizli anahtarlar ekrana YAZDIRILMAZ.
// GUVENLIK: Hicbir zaman eski projeye yazmaz/silmez; sadece okur. Silme (yeni projedeki tohum satirlari) sadece hedefte yapilir.
import { readFileSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';

function env(name) {
  const line = readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith(name + '='));
  return line ? line.slice(name.length + 1).trim().replace(/^["']|["']$/g, '') : '';
}
const token = env('SUPABASE_ACCESS_TOKEN');
if (!token) throw new Error('.env icinde SUPABASE_ACCESS_TOKEN yok');

const api = async (ref, method, path, body) => {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`https://api.supabase.com/v1/projects/${ref}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await r.text();
    if (r.status === 429 && attempt < 5) {
      await new Promise((res) => setTimeout(res, 2000 * (attempt + 1)));
      continue;
    }
    if (!r.ok) throw new Error(`${method} ${path} -> ${r.status}: ${text.slice(0, 400)}`);
    return text ? JSON.parse(text) : null;
  }
};
const sql = (ref, query) => api(ref, 'POST', '/database/query', { query });

const [mode, a, b] = process.argv.slice(2);

// ---------------------------------------------------------------- setup
async function setup(ref) {
  console.log('1/4 Eklentiler ve tablolar...');
  await sql(ref, 'create extension if not exists pg_cron;');
  for (const f of readdirSync('supabase/migrations').sort()) {
    await sql(ref, readFileSync(`supabase/migrations/${f}`, 'utf8'));
    console.log('   ✓', f);
  }
  console.log('2/4 Misafir girisi...');
  await api(ref, 'PATCH', '/config/auth', { external_anonymous_users_enabled: true });
  console.log('3/4 Oyun kurallari paketleniyor...');
  execSync('npm run build:server', { stdio: 'ignore' });
  console.log('4/4 "game" fonksiyonu yayinlaniyor...');
  execSync(`npx --yes supabase@latest functions deploy game --project-ref ${ref} --no-verify-jwt --use-api --yes`, {
    stdio: 'inherit',
    env: { ...process.env, SUPABASE_ACCESS_TOKEN: token },
  });
  console.log('Tamam ✓ yeni sunucu kuruldu:', ref);
}

// ---------------------------------------------------------------- copy
const AUTH_TABLES = ['users', 'identities', 'sessions', 'refresh_tokens', 'mfa_amr_claims'];
const BATCH = 250;

async function columnsOf(ref, schema, table) {
  const rows = await sql(ref, `select column_name from information_schema.columns where table_schema='${schema}' and table_name='${table}' and is_generated='NEVER' order by ordinal_position`);
  return rows.map((r) => r.column_name);
}
async function hasIdentity(ref, schema, table) {
  const rows = await sql(ref, `select 1 from information_schema.columns where table_schema='${schema}' and table_name='${table}' and is_identity='YES' and identity_generation='ALWAYS' limit 1`);
  return rows.length > 0;
}

async function copyTable(from, to, schema, table, wipe) {
  const dstCols = await columnsOf(to, schema, table);
  const srcCols = new Set(await columnsOf(from, schema, table));
  const cols = dstCols.filter((c) => srcCols.has(c));
  if (!cols.length) return 0;
  const q = cols.map((c) => `"${c}"`).join(', ');
  const over = (await hasIdentity(to, schema, table)) ? ' overriding system value' : '';
  if (wipe) await sql(to, `set session_replication_role = replica; delete from "${schema}"."${table}";`);
  let n = 0;
  for (let off = 0; ; off += BATCH) {
    const [{ j }] = await sql(from, `select coalesce(json_agg(t), '[]') as j from (select ${q} from "${schema}"."${table}" order by ctid limit ${BATCH} offset ${off}) t`);
    const rows = typeof j === 'string' ? JSON.parse(j) : j;
    if (!rows.length) break;
    const json = JSON.stringify(rows);
    if (json.includes('$ludora$')) throw new Error(`${table}: beklenmeyen veri`);
    await sql(to, `set session_replication_role = replica; insert into "${schema}"."${table}" (${q})${over} select ${q} from json_populate_recordset(null::"${schema}"."${table}", $ludora$${json}$ludora$) on conflict do nothing;`);
    n += rows.length;
    if (rows.length < BATCH) break;
  }
  return n;
}

async function copy(from, to) {
  if (!from || !to || from === to) throw new Error('eski ve yeni proje farkli olmali');
  // 1) Hesaplar ve oturumlar (misafirler kendi hesabina devam edebilsin)
  console.log('1/5 Hesaplar ve oturumlar...');
  for (const t of AUTH_TABLES) console.log(`   ✓ auth.${t}: ${await copyTable(from, to, 'auth', t, false)}`);
  // 2) Oyun verileri (yeni projede kurulumun koydugu tohum satirlari silinip eskileri yazilir)
  console.log('2/5 Oyun verileri...');
  const tables = (await sql(from, `select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1`)).map((r) => r.table_name);
  const dstTables = new Set((await sql(to, `select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'`)).map((r) => r.table_name));
  for (const t of tables) {
    if (!dstTables.has(t)) {
      console.log(`   ! ${t}: yeni projede yok, atlandi`);
      continue;
    }
    console.log(`   ✓ ${t}: ${await copyTable(from, to, 'public', t, true)}`);
  }
  // 3) Sayaclar
  console.log('3/5 Sayaclar...');
  const seqs = await sql(to, `select format('select setval(%L, coalesce((select max(%I) from %I.%I), 0) + 1, false)', s.oid::regclass, a.attname, n.nspname, c.relname) as q
    from pg_class s join pg_depend d on d.objid = s.oid and d.deptype in ('a','i') join pg_class c on c.oid = d.refobjid
    join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum = d.refobjsubid
    where s.relkind = 'S' and n.nspname in ('public','auth')`);
  for (const s of seqs) await sql(to, s.q);
  console.log(`   ✓ ${seqs.length}`);
  // 4) Eski adresleri yenisiyle degistir (avatar baglantilari vb.)
  console.log('4/5 Adresler...');
  const cols = await sql(to, `select table_name, column_name, data_type from information_schema.columns where table_schema='public' and data_type in ('text','jsonb','character varying')`);
  let fixed = 0;
  for (const c of cols) {
    const col = c.data_type === 'jsonb' ? `"${c.column_name}"::text` : `"${c.column_name}"`;
    const set = c.data_type === 'jsonb' ? `replace(${col}, '${from}', '${to}')::jsonb` : `replace(${col}, '${from}', '${to}')`;
    const r = await sql(to, `with u as (update public."${c.table_name}" set "${c.column_name}" = ${set} where ${col} like '%${from}%' returning 1) select count(*)::int as n from u`);
    fixed += r[0]?.n ?? 0;
  }
  console.log(`   ✓ ${fixed} alan`);
  // 5) Avatar dosyalari
  console.log('5/5 Dosyalar...');
  const key = async (ref) => {
    const keys = await api(ref, 'GET', '/api-keys?reveal=true');
    const k = keys.find((x) => x.name === 'service_role') ?? keys.find((x) => x.type === 'secret');
    return k.api_key;
  };
  const [kFrom, kTo] = [await key(from), await key(to)];
  const objs = await sql(from, `select bucket_id, name, metadata->>'mimetype' as mime from storage.objects`);
  for (const o of objs) {
    const path = `${o.bucket_id}/${o.name.split('/').map(encodeURIComponent).join('/')}`;
    const got = await fetch(`https://${from}.supabase.co/storage/v1/object/${path}`, { headers: { Authorization: `Bearer ${kFrom}`, apikey: kFrom } });
    if (!got.ok) {
      console.log(`   ! ${o.name}: indirilemedi (${got.status})`);
      continue;
    }
    const body = Buffer.from(await got.arrayBuffer());
    const put = await fetch(`https://${to}.supabase.co/storage/v1/object/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kTo}`, apikey: kTo, 'Content-Type': o.mime || 'application/octet-stream', 'x-upsert': 'true' },
      body,
    });
    console.log(`   ${put.ok ? '✓' : '!'} ${o.name}${put.ok ? '' : ` (${put.status})`}`);
  }
  console.log('Tamam ✓ veriler tasindi.');
}

if (mode === 'setup' && a) await setup(a);
else if (mode === 'copy' && a && b) await copy(a, b);
else console.log('Kullanim: setup <yeniRef> | copy <eskiRef> <yeniRef>');
