// Ulke bayragi (flag-icons, MIT). Bayrak gizlenmisse notr dunya simgesi.
import { useEffect, useState } from 'react';

const FLAGS = import.meta.glob('/node_modules/flag-icons/flags/4x3/*.svg', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>;
const urlCache = new Map<string, string>();

/** Iki harfli ulke kodlari (ozel bolgeler haric). */
export const COUNTRY_CODES = Object.keys(FLAGS)
  .map((k) => k.split('/').pop()!.replace('.svg', ''))
  .filter((c) => /^[a-z]{2}$/.test(c) && !['eu', 'un', 'xx', 'arab', 'cefta', 'eac', 'pc', 'sh'].includes(c))
  .map((c) => c.toUpperCase());

export function countryName(code: string, lang: string): string {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Ulke onerisi: cihazin bolge ayari (tr-TR -> TR), yoksa saat dilimi. IP/konum KULLANILMAZ. */
export function suggestCountry(): string | null {
  const langs = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [];
  for (const l of langs) {
    const m = /-([A-Za-z]{2})$/.exec(l);
    if (m && COUNTRY_CODES.includes(m[1].toUpperCase())) return m[1].toUpperCase();
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    const TZ: Record<string, string> = { 'Europe/Istanbul': 'TR', 'Asia/Karachi': 'PK', 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Dhaka': 'BD', 'Asia/Jakarta': 'ID', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Ho_Chi_Minh': 'VN', 'Asia/Saigon': 'VN', 'Asia/Bangkok': 'TH', 'Asia/Manila': 'PH', 'Asia/Shanghai': 'CN', 'Asia/Seoul': 'KR', 'Asia/Tokyo': 'JP', 'Europe/Moscow': 'RU', 'Europe/Kiev': 'UA', 'Europe/Kyiv': 'UA', 'Europe/Berlin': 'DE', 'Europe/Paris': 'FR', 'Europe/Madrid': 'ES', 'Europe/Rome': 'IT', 'Europe/Lisbon': 'PT', 'America/Sao_Paulo': 'BR', 'Asia/Baku': 'AZ', 'Africa/Nairobi': 'KE', 'Africa/Lagos': 'NG', 'Asia/Tehran': 'IR', 'Asia/Riyadh': 'SA', 'Africa/Cairo': 'EG', 'Asia/Dubai': 'AE', 'Europe/London': 'GB', 'America/New_York': 'US', 'America/Chicago': 'US', 'America/Los_Angeles': 'US' };
    return TZ[tz] ?? null;
  } catch {
    return null;
  }
}

export function Flag({ code, size = 18, title }: { code?: string | null; size?: number; title?: string }) {
  const c = code?.toLowerCase() ?? '';
  const loader = FLAGS[`/node_modules/flag-icons/flags/4x3/${c}.svg`];
  const [url, setUrl] = useState<string | null>(urlCache.get(c) ?? null);
  useEffect(() => {
    if (!loader || urlCache.has(c)) return;
    loader().then((u) => {
      urlCache.set(c, u);
      setUrl(u);
    });
  }, [c, loader]);
  const h = Math.round((size * 3) / 4);
  if (!c || !loader)
    return (
      <svg className="flag flag--globe" width={size} height={h} viewBox="0 0 24 18" role="img" aria-label={title ?? 'globe'}>
        <rect width="24" height="18" rx="3" fill="#24524a" />
        <circle cx="12" cy="9" r="6" fill="none" stroke="#f6ebd9" strokeWidth="1.3" />
        <path d="M6 9h12M12 3c-2.5 3-2.5 9 0 12M12 3c2.5 3 2.5 9 0 12" fill="none" stroke="#f6ebd9" strokeWidth="1.1" />
      </svg>
    );
  return url ? <img className="flag" src={url} width={size} height={h} alt={title ?? code ?? ''} loading="lazy" /> : <span className="flag flag--ph" style={{ width: size, height: h }} />;
}
