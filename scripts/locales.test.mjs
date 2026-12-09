import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// i18n.ts tarayici gerektirir; dil listesi dosyadan okunur
const LANGS = [...readFileSync('src/i18n.ts', 'utf8').matchAll(/\{ code: '([a-z]+)'/g)].map((m) => ({ code: m[1] }));

// Her dil A'dan Z'ye tam olmali: yeni bir yazi eklenip bir dilde unutulursa bu test uyarir.
// Eksikleri tamamlamak icin: node scripts/translate-locales.mjs
const dir = 'src/locales';
const load = (l) => JSON.parse(readFileSync(`${dir}/${l}.json`, 'utf8'));
const flat = (o, p = '', out = {}) => {
  for (const [k, v] of Object.entries(o)) {
    const key = p ? `${p}.${k}` : k;
    if (v && typeof v === 'object') flat(v, key, out);
    else out[key] = String(v);
  }
  return out;
};
const holders = (s) => (s.match(/\{\{[^}]+\}\}/g) ?? []).sort().join('|');
const en = flat(load('en'));

describe('ceviriler', () => {
  it('her dil dosyasi listede, listedeki her dilin dosyasi var', () => {
    const files = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
    expect(files).toEqual(LANGS.map((l) => l.code).sort());
  });

  for (const { code } of LANGS) {
    it(`${code}: eksik yazi yok, {{yer tutucular}} ayni`, () => {
      const x = flat(load(code));
      const missing = Object.keys(en).filter((k) => !x[k]?.trim());
      const broken = Object.keys(en).filter((k) => x[k] && holders(x[k]) !== holders(en[k]));
      expect(missing).toEqual([]);
      expect(broken).toEqual([]);
    });
  }
});
