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
