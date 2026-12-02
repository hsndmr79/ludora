// Eksik ceviri metinlerini Claude ile tamamlar (Ingilizce kaynaktan).
// Sadece EKSIK anahtarlari doldurur; elle yazilmis cevirilere dokunmaz.
// Kullanim:  .env dosyasina ANTHROPIC_API_KEY=... ekleyin, sonra:  node scripts/translate-locales.mjs [dil1 dil2 ...]
// Istege bagli: AI_MODEL (varsayilan claude-opus-5-5).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';

const env = (n) => process.env[n] ?? (readFileSync('.env', 'utf8').split(/\r?\n/).find((l) => l.startsWith(n + '=')) ?? '').slice(n.length + 1).trim();
const KEY = env('ANTHROPIC_API_KEY');
if (!KEY) {
  console.log('ANTHROPIC_API_KEY bulunamadi (.env). Islem yapilmadi.');
  process.exit(1);
}
const MODEL = env('AI_MODEL') || 'claude-opus-5-5';
const client = new Anthropic({ apiKey: KEY });

const NAMES = { ar: 'Arabic', fa: 'Persian', ur: 'Urdu', hi: 'Hindi', bn: 'Bengali', id: 'Indonesian', ms: 'Malay', vi: 'Vietnamese', th: 'Thai', fil: 'Filipino', zh: 'Simplified Chinese', ko: 'Korean', ja: 'Japanese', ru: 'Russian', uk: 'Ukrainian', de: 'German', fr: 'French', es: 'Spanish', pt: 'Portuguese (Brazil)', it: 'Italian', az: 'Azerbaijani', sw: 'Swahili', ha: 'Hausa', yo: 'Yoruba' };
const langs = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(NAMES);
const en = JSON.parse(readFileSync('src/locales/en.json', 'utf8'));

/** Duzlestir: { "a.b.0": "..." } (diziler indeksle). */
function flatten(o, p = '', out = {}) {
  if (typeof o === 'string') out[p] = o;
  else if (Array.isArray(o)) o.forEach((v, i) => flatten(v, `${p}.${i}`, out));
  else for (const [k, v] of Object.entries(o)) flatten(v, p ? `${p}.${k}` : k, out);
  return out;
}
function setPath(obj, path, value, template) {
  const parts = path.split('.');
  let cur = obj;
  let tpl = template;
  for (let i = 0; i < parts.length - 1; i++) {
    tpl = tpl[parts[i]];
    if (cur[parts[i]] === undefined) cur[parts[i]] = Array.isArray(tpl) ? [] : {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

const SYSTEM = `You localize the UI of Ludora, a friendly social classic-games hall (Pişti, Tavla/backgammon, Okey, 101 Okey) for adults on Pi Network.
Rules: translate naturally and concisely for mobile buttons and labels; keep every {{placeholder}} exactly; keep emojis, numbers and the names Ludora, Pi, Pioneer, Okey, Pişti, Tavla, VIP unchanged; chips (çip) and gems (elmas) are in-game items with no money value; never add content.`;

async function translate(lang, entries) {
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 32000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: {
      effort: 'low',
      format: {
        type: 'json_schema',
        schema: {
          type: 'object',
          properties: { items: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, text: { type: 'string' } }, required: ['key', 'text'], additionalProperties: false } } },
          required: ['items'],
          additionalProperties: false,
        },
      },
    },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Target language: ${NAMES[lang]} (${lang}). Translate each English text. Return one item per key.\n\n${JSON.stringify(Object.fromEntries(entries))}` }],
  });
  if (res.stop_reason === 'refusal') throw new Error('refused');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(text).items;
}

const flatEn = flatten(en);
for (const lang of langs) {
  const file = `src/locales/${lang}.json`;
  const cur = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const have = flatten(cur);
  const missing = Object.entries(flatEn).filter(([k]) => have[k] === undefined);
  if (!missing.length) {
    console.log(`${lang}: eksik yok`);
    continue;
  }
  console.log(`${lang}: ${missing.length} metin cevriliyor…`);
  for (let i = 0; i < missing.length; i += 120) {
    const chunk = missing.slice(i, i + 120);
    try {
      const items = await translate(lang, chunk);
      for (const it of items) if (flatEn[it.key] !== undefined && typeof it.text === 'string') setPath(cur, it.key, it.text, en);
      writeFileSync(file, JSON.stringify(cur, null, 2) + '\n');
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) console.log('  hiz siniri; biraz sonra tekrar calistirin');
      else console.log(`  hata: ${e.message}`);
      break;
    }
  }
  console.log(`${lang}: tamam`);
}
