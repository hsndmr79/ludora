/** Sayilari secili dilin bicimiyle yazar (ornek: tr 1.800 / en 1,800). */
export function formatNumber(n: number, lang: string): string {
  try {
    return new Intl.NumberFormat(lang).format(n);
  } catch {
    return String(n);
  }
}
