// Yapay zeka (Claude) cagrilari - SADECE sunucuda. Anahtar: ANTHROPIC_API_KEY (Supabase secret).
// Kisisel veri (ad-soyad, foto, sohbet icerigi) yapay zekaya GONDERILMEZ; yalnizca anonim, toplu sayilar
// ve cevrilecek tek bir mesaj metni (kim yazdigi olmadan) gider.
// Model: AI_MODEL (varsayilan claude-opus-5-5). Maliyeti dusurmek icin README'deki secenege bakin.
// @ts-nocheck
import Anthropic from 'npm:@anthropic-ai/sdk';
import { HttpError } from './lib.ts';

const KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const MODEL = Deno.env.get('AI_MODEL') ?? 'claude-opus-5-5';
const TRANSLATE_MODEL = Deno.env.get('AI_TRANSLATE_MODEL') ?? MODEL;

export const aiEnabled = () => !!KEY;
const client = KEY ? new Anthropic({ apiKey: KEY }) : null;

async function run(opts: { model?: string; system: string; user: string; maxTokens: number; effort: 'low' | 'medium' | 'high'; schema?: object }) {
  if (!client) throw new HttpError(503, 'ai:disabled');
  const params: any = {
    model: opts.model ?? MODEL,
    max_tokens: opts.maxTokens,
    system: opts.system,
    messages: [{ role: 'user', content: opts.user }],
    output_config: { effort: opts.effort, ...(opts.schema ? { format: { type: 'json_schema', schema: opts.schema } } : {}) },
    // Guvenlik siniflandiricisi reddederse ayni istek uygun modelde tekrar dener
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  };
  let res;
  try {
    res = await client.beta.messages.create(params);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) throw new HttpError(429, 'ai:busy');
    if (e instanceof Anthropic.AuthenticationError) throw new HttpError(503, 'ai:key');
    if (e instanceof Anthropic.APIError) throw new HttpError(502, `ai:${e.status}`);
    throw new HttpError(502, 'ai:network');
  }
  if (res.stop_reason === 'refusal') throw new HttpError(422, 'ai:refused');
  const text = res.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');
  if (!opts.schema) return text.trim();
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(502, 'ai:json');
  }
}

/** Tek sohbet mesajini cevirir. */
export async function aiTranslate(text: string, lang: string): Promise<string> {
  return run({
    model: TRANSLATE_MODEL,
    system: 'You translate short game-chat messages. Reply with ONLY the translation, no quotes or notes. Keep emojis, names and numbers. If the text is already in the target language, return it unchanged.',
    user: `Target language (BCP-47): ${lang}\nMessage:\n${text}`,
    maxTokens: 400,
    effort: 'low',
  });
}

/** Duyuru metnini (baslik + govde) verilen dillere cevirir. */
export async function aiTranslateMany(title: string, body: string, langs: string[]): Promise<Record<string, { title: string; body: string }>> {
  const out = await run({
    model: TRANSLATE_MODEL,
    system: 'You are the localization team of Ludora, a friendly social classic-games hall (Pişti, Tavla, Okey). Translate official announcements naturally and warmly for players. Keep game names (Okey, Pişti, Tavla, 101 Okey), currency names, numbers and dates exactly. Never add content.',
    user: `Translate this announcement into each of these languages: ${langs.join(', ')}.\nReturn one item per language code.\n\nTITLE:\n${title}\n\nBODY:\n${body}`,
    maxTokens: 16000,
    effort: 'low',
    schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: { type: 'object', properties: { lang: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' } }, required: ['lang', 'title', 'body'], additionalProperties: false },
        },
      },
      required: ['items'],
      additionalProperties: false,
    },
  });
  const map: Record<string, { title: string; body: string }> = {};
  for (const it of out.items ?? []) map[it.lang] = { title: it.title, body: it.body };
  return map;
}

const ANALYST = `Sen Ludora oyun salonunun veri analisti ve fiyat danismanisin. Proje sahibi kod bilmiyor; ona Turkce, sade ve kisa cevap ver.
Kurallar:
- Sadece sana verilen toplu istatistiklere dayan; veri yoksa "bu veri henuz yok" de, uydurma.
- Cip satin alinamaz ve paraya/Pi'ye cevrilemez; kumar benzeri hicbir oneri yapma (cip satisi, sansa dayali kutu, Pi odullu turnuva onerme).
- Fiyat/oran onerirken gerekcesini ve beklenen etkisini yaz. Onerilerin otomatik uygulanmaz; proje sahibi onaylar.
- Oneri yalnizca su ayar yollarini degistirebilir: economy.rake, economy.adReward, economy.adDailyLimit, economy.startChips, economy.welcomeBack.normal, economy.welcomeBack.vip, economy.fixedWinPrize, shop.gemPacks.<small|medium|large>.pi, shop.gemPacks.<small|medium|large>.gems, shop.vipPlans.<week|month>.gems, shop.giftPrices.<hediyeId>, shop.cosmeticPrices.<urunId>, invite.inviterChips, invite.inviteeChips, birthday.chips, birthday.gems.`;

const PROPOSALS = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      path: { type: 'string' },
      from: { type: 'number' },
      to: { type: 'number' },
      reason: { type: 'string' },
      effect: { type: 'string' },
    },
    required: ['path', 'from', 'to', 'reason', 'effect'],
    additionalProperties: false,
  },
};

/** Yonetici sorusu: cevap + (varsa) onayli uygulanacak fiyat onerileri. */
export async function aiAsk(question: string, stats: unknown, config: unknown, history: { q: string; a: string }[] = []) {
  const past = history
    .slice(-6)
    .map((h) => `Soru: ${h.q}\nCevap: ${h.a}`)
    .join('\n\n');
  return run({
    system: ANALYST,
    user: `GUNCEL AYARLAR (JSON):\n${JSON.stringify(config)}\n\nISTATISTIKLER (JSON, anonim ve toplu):\n${JSON.stringify(stats)}\n\n${past ? `ONCEKI KONUSMA:\n${past}\n\n` : ''}SORU:\n${question}`,
    maxTokens: 8000,
    effort: 'medium',
    schema: { type: 'object', properties: { answer: { type: 'string' }, proposals: PROPOSALS }, required: ['answer', 'proposals'], additionalProperties: false },
  });
}

/** Gunluk/haftalik/aylik tam sistem raporu. */
export async function aiReport(stats: unknown, config: unknown) {
  return run({
    system: ANALYST,
    user: `Asagidaki verilerle bugunun tam sistem raporunu hazirla. Bolumler: Oyuncular (aktif, yeni, birakan, birakma orani), Pasif oyuncular ve geri kazanma onerileri, Reklamlar, Cip ve gelir (enflasyon var mi?), Oyun bazinda, Sikayet ve guvenlik, Uyarilar (ani gelir dususu, olagandisi cip artisi, sikayet artisi), Oneriler. Her bolum kisa madde isaretli olsun.\n\nAYARLAR:\n${JSON.stringify(config)}\n\nISTATISTIKLER:\n${JSON.stringify(stats)}`,
    maxTokens: 16000,
    effort: 'medium',
    schema: {
      type: 'object',
      properties: { title: { type: 'string' }, markdown: { type: 'string' }, alerts: { type: 'array', items: { type: 'string' } }, proposals: PROPOSALS },
      required: ['title', 'markdown', 'alerts', 'proposals'],
      additionalProperties: false,
    },
  });
}
