// Yasal sayfalarin basliklari: ana sayfa ve ayarlar sadece bunlari kullanir, uzun metinler sayfa acilinca yuklenir.
export type LegalPage = 'privacy' | 'terms' | 'kvkk' | 'community' | 'deletion';

export const LEGAL_TITLES: Record<'tr' | 'en', Record<LegalPage, string>> = {
  tr: { privacy: 'Gizlilik Politikası', terms: 'Kullanım Şartları', kvkk: 'KVKK Aydınlatma Metni', community: 'Topluluk Kuralları', deletion: 'Hesap ve Veri Silme' },
  en: { privacy: 'Privacy Policy', terms: 'Terms of Use', kvkk: 'KVKK Information Notice (Türkiye)', community: 'Community Guidelines', deletion: 'Account and Data Deletion' },
};
export const legalTitle = (lang: string, page: LegalPage) => LEGAL_TITLES[lang === 'tr' ? 'tr' : 'en'][page];
export const LEGAL_PAGES: LegalPage[] = ['terms', 'privacy', 'kvkk', 'community', 'deletion'];
