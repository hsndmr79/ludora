/** Sayilari secili dilin bicimiyle yazar (ornek: tr 1.800 / en 1,800). */
export function formatNumber(n: number, lang: string): string {
  try {
    return new Intl.NumberFormat(lang).format(n);
  } catch {
    return String(n);
  }
}

/** Kisa sayi: 100.000 -> 100B (tr) / 100K (en). */
export function formatCompact(n: number, lang: string): string {
  try {
    return new Intl.NumberFormat(lang, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  } catch {
    return String(n);
  }
}

/** Cuzdandaki miktar: 1 milyona kadar tam yazilir (5.000), "5 B" gibi anlasilmaz kisaltma cikmaz; ustu kisaltilir (1,2 Mn). */
export function formatChips(n: number, lang: string): string {
  return Math.abs(n) < 1_000_000 ? formatNumber(n, lang) : formatCompact(n, lang);
}
