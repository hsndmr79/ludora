// Gemini ile gorsel uretir. Anahtar GEMINI_API_KEY ortam degiskeninden okunur (asla yazdirilmaz).
// Kullanim: node gen-image.mjs <cikti.png> "<prompt>" [--ref ornek.jpg ...] [--model ad] [--ratio 3:2] [--size 2K]
import { readFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
const out = args.shift();
const prompt = args.shift();
const refs = [];
let model = 'gemini-3-pro-image', ratio = '3:2', size = '2K';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--ref') refs.push(args[++i]);
  else if (args[i] === '--model') model = args[++i];
  else if (args[i] === '--ratio') ratio = args[++i];
  else if (args[i] === '--size') size = args[++i];
}
const key = process.env.GEMINI_API_KEY;
if (!key) { console.error('GEMINI_API_KEY yok'); process.exit(2); }
const parts = refs.map((p) => ({ inlineData: { mimeType: p.endsWith('.png') ? 'image/png' : 'image/jpeg', data: readFileSync(p).toString('base64') } }));
parts.push({ text: prompt });
const body = { contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: ratio, imageSize: size } } };
const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
  body: JSON.stringify(body),
});
const j = await res.json();
if (!res.ok) { console.error('HATA', res.status, JSON.stringify(j.error ?? j).slice(0, 600)); process.exit(1); }
let n = 0;
for (const p of j.candidates?.[0]?.content?.parts ?? []) {
  if (p.inlineData?.data) { writeFileSync(n ? out.replace(/(\.\w+)$/, `-${n}$1`) : out, Buffer.from(p.inlineData.data, 'base64')); n++; }
  else if (p.text) console.log('metin:', p.text.slice(0, 200));
}
console.log(n ? `kaydedildi: ${n} gorsel` : 'gorsel gelmedi: ' + JSON.stringify(j).slice(0, 400));
if (j.usageMetadata) console.log('kullanim:', JSON.stringify(j.usageMetadata));
