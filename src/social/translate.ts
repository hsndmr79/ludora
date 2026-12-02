// Sohbet cevirisi: sunucu tarafinda (anahtar sunucuda). Servis kapaliysa null doner.
import { callGame } from '../net/supabase';

const cache = new Map<string, string>();

export async function translateText(text: string, lang: string): Promise<string | null> {
  const k = `${lang}|${text}`;
  if (cache.has(k)) return cache.get(k)!;
  try {
    const r = await callGame<{ text: string }>('translate', { text, lang });
    cache.set(k, r.text);
    return r.text;
  } catch {
    return null;
  }
}
