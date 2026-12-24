// Canlidan indirilen "game" fonksiyonunun depodaki hangi surumle ayni oldugunu bulur.
// Kullanim: node scripts/canli-surum.mjs <indirilen supabase/functions/game klasoru>
// Uyan surum yoksa en yakin surumu ve farkli dosyalarin adini yazar, 1 ile cikar.
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const DIR = 'supabase/functions/game';
const live = process.argv[2];
const norm = (s) => s.replace(/\r\n/g, '\n').trimEnd();
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 26 });

const files = Object.fromEntries(readdirSync(live).filter((f) => f.endsWith('.ts')).map((f) => [f, norm(readFileSync(join(live, f), 'utf8'))]));
if (!files['index.ts']) {
  console.log('Indirilen klasorde index.ts yok');
  process.exit(1);
}
let best = null;
for (const c of git('log', '--format=%H', '--', DIR).split('\n').filter(Boolean)) {
  const names = git('ls-tree', '--name-only', c, `${DIR}/`).split('\n').filter((f) => f.endsWith('.ts')).map((f) => f.slice(DIR.length + 1));
  const diff = [...new Set([...names, ...Object.keys(files)])].filter((f) => !names.includes(f) || norm(git('show', `${c}:${DIR}/${f}`)) !== files[f]);
  if (!diff.length) {
    console.log(`Canlidaki surum: ${git('log', '-1', '--format=%h %cs %s', c).trim()}`);
    process.exit(0);
  }
  if (!best || diff.length < best.diff.length) best = { c, diff };
}
console.log(`Uyan surum yok. En yakini ${best?.c.slice(0, 7)}, farkli dosyalar: ${best?.diff.join(', ')}`);
process.exit(1);
