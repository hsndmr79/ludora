// Eksik ceviri yazilarini Gemini ile tamamlar (src/locales/<dil>.json).
// Kullanim: node scripts/translate-locales.mjs [dil ...]      (dil verilmezse hepsi)
// Gerekenler: GEMINI_API_KEY ortam degiskeni (ekrana YAZDIRILMAZ).
// - Kaynak: en.json (+ baglam icin asil metin tr.json). Var olan ceviriler korunur, sadece eksikler cevrilir.
// - Her parca bitince dosya kaydedilir: kota dolarsa tekrar calistirinca kaldigi yerden devam eder.
// - {{yer_tutucu}} isaretleri ve oyun adlari korunur; bozuk gelen yazi kaydedilmez (Ingilizce gorunur).
import { readFileSync, writeFileSync } from 'node:fs';

const KEY = process.env.GEMINI_API_KEY;
if (!KEY) throw new Error('GEMINI_API_KEY yok');
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const CHUNK = 120;

const NAMES = {
  ar: 'Arabic', fa: 'Persian (Farsi)', ur: 'Urdu', hi: 'Hindi', bn: 'Bengali', id: 'Indonesian', ms: 'Malay',
  vi: 'Vietnamese', th: 'Thai', fil: 'Filipino (Tagalog)', zh: 'Simplified Chinese', ko: 'Korean', ja: 'Japanese',
  ru: 'Russian', uk: 'Ukrainian', de: 'German', fr: 'French', es: 'Spanish', pt: 'Brazilian Portuguese',
  it: 'Italian', az: 'Azerbaijani', sw: 'Swahili', ha: 'Hausa', yo: 'Yoruba',
};

const read = (l) => JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8'));
const flat = (o, p = '', out = {}) => {
  for (const [k, v] of Object.entries(o)) {
    const key = p ? `${p}.${k}` : k;
    if (v && typeof v === 'object') flat(v, key, out);
    else out[key] = v;
  }
  return out;
};
/** en.json siralamasiyla yeniden kurar. */
const build = (shape, values, p = '') => {
  if (Array.isArray(shape)) {
    // liste: hepsi tamamsa yaz (eksik eleman Ingilizceye dussun diye yarim liste yazilmaz)
    const arr = shape.map((v, i) => (v && typeof v === 'object' ? build(v, values, `${p}.${i}`) : values[`${p}.${i}`]));
    return arr.every((v) => v !== undefined) ? arr : undefined;
  }
  const out = {};
  for (const [k, v] of Object.entries(shape)) {
    const key = p ? `${p}.${k}` : k;
    if (v && typeof v === 'object') {
      const sub = build(v, values, key);
      if (sub !== undefined && (Array.isArray(sub) || Object.keys(sub).length)) out[k] = sub;
    } else if (values[key] !== undefined) out[k] = values[key];
  }
  return out;
};
const holders = (s) => (String(s).match(/\{\{[^}]+\}\}/g) ?? []).sort().join('|');

const en = read('en');
const enFlat = flat(en);
const trFlat = flat(read('tr'));

const prompt = (lang, items) => `You translate the user interface of "Ludora", a mobile game hall (Turkish card/tile/board games, played inside Pi Browser for the Pi Network community) into ${lang}.
Rules:
- Return ONLY a JSON object with exactly the same keys; each value is the ${lang} translation as a plain string — never echo the {"en","tr"} input objects, never return objects or arrays as values. Example shape: {"gameAccess.title": "<the ${lang} title>"} — write the translation itself, not the source texts.
- Each item gives "en" (English) and "tr" (the original Turkish) — use both to understand the meaning; translate from the meaning.
- Keep every {{placeholder}} exactly as written (same spelling, do not translate inside the braces).
- Keep emoji, numbers, symbols, line breaks (\\n) and punctuation style.
- Do NOT translate these names: Ludora, Pi, Pi Network, Okey, 101 Okey, Çanak Okey, Batak, Pişti, Tavla, Poker, Satranç, Rulet, Bilardo, Kahvehane. (A short explanatory word next to them is fine where the English has one.)
- Game words: "okey" tile = joker tile; "çanak" = the shared pot; "el" = hand/round; "taş" = tile; "istaka" = tile rack; "pul" = checker; "zar" = dice; "koz" = trump.
- Short, natural, friendly wording like a real mobile game; buttons stay short. Use the informal "you" where the language has a casual game register.
Items:
${JSON.stringify(items)}`;

async function ask(text) {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    });
    const body = await r.text();
    if (r.status === 429 || r.status >= 500) {
      if (attempt >= 6) throw new Error(`kota/sunucu: ${r.status} ${body.slice(0, 300)}`);
      const wait = r.status === 429 ? 30_000 * (attempt + 1) : 5_000 * (attempt + 1);
      console.log(`   … bekleniyor (${r.status}), ${wait / 1000} sn`);
      await new Promise((res) => setTimeout(res, wait));
      continue;
    }
    if (!r.ok) throw new Error(`${r.status} ${body.slice(0, 300)}`);
    const out = JSON.parse(body).candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
    return JSON.parse(out);
  }
}

async function run(code) {
  const lang = NAMES[code];
  if (!lang) throw new Error(`bilinmeyen dil ${code}`);
  const have = flat(read(code));
  // Gemini ara sira bozuk cevap verir: eksikler daha kucuk parcalarla birkac tur yeniden denenir
  for (const size of [CHUNK, 40, 10]) {
    const left = await pass(code, lang, have, size);
    if (!left) return;
  }
}

async function pass(code, lang, have, size) {
  const missing = Object.keys(enFlat).filter((k) => typeof have[k] !== 'string' || have[k] === '');
  console.log(`${code} (${lang}): ${missing.length} eksik`);
  if (!missing.length) return 0;
  let bad = 0;
  for (let i = 0; i < missing.length; i += size) {
    const keys = missing.slice(i, i + size);
    const items = Object.fromEntries(keys.map((k) => [k, { en: enFlat[k], tr: trFlat[k] ?? enFlat[k] }]));
    let got;
    try {
      got = await ask(prompt(lang, items));
    } catch (e) {
      if (String(e.message).startsWith('kota')) throw e;
      bad += keys.length;
      console.warn(`   ${code}: ${keys[0]}-${keys[keys.length - 1]} cevirisi basarisiz: ${e.message}`);
      continue;
    }
    // Gemini bazen cevabi ic ice JSON dondurur; duz anahtarlara cevir
    const gotFlat = got && typeof got === 'object' ? flat(got) : {};
    for (const k of keys) {
      const v = gotFlat[k] ?? got?.[k];
      if (typeof v !== 'string' || !v.trim() || holders(v) !== holders(enFlat[k])) {
        bad++;
        continue;
      }
      have[k] = v;
    }
    writeFileSync(`src/locales/${code}.json`, JSON.stringify(build(en, have), null, 2) + '\n');
    await new Promise((res) => setTimeout(res, 2_000));
  }
  console.log(`   ${code}: tur bitti${bad ? `, ${bad} yazi yeniden denenecek` : ''}`);
  return bad;
}

const langs = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(NAMES);
for (const l of langs) await run(l);
