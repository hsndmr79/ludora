import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Yeni dil eklemek: src/locales altina <kod>.json ekle ve LANGS listesine yaz. Baska bir sey gerekmez.
// Acilista yalnizca oyuncunun dili indirilir; diger diller secilince ayri dosya olarak gelir (ilk acilis hizli).
export const LANGS = [
  { code: 'tr', native: 'Türkçe', flag: 'TR' },
  { code: 'en', native: 'English', flag: 'GB' },
  { code: 'ar', native: 'العربية', flag: 'SA' },
  { code: 'fa', native: 'فارسی', flag: 'IR' },
  { code: 'ur', native: 'اردو', flag: 'PK' },
  { code: 'hi', native: 'हिन्दी', flag: 'IN' },
  { code: 'bn', native: 'বাংলা', flag: 'BD' },
  { code: 'id', native: 'Bahasa Indonesia', flag: 'ID' },
  { code: 'ms', native: 'Bahasa Melayu', flag: 'MY' },
  { code: 'vi', native: 'Tiếng Việt', flag: 'VN' },
  { code: 'th', native: 'ไทย', flag: 'TH' },
  { code: 'fil', native: 'Filipino', flag: 'PH' },
  { code: 'zh', native: '简体中文', flag: 'CN' },
  { code: 'ko', native: '한국어', flag: 'KR' },
  { code: 'ja', native: '日本語', flag: 'JP' },
  { code: 'ru', native: 'Русский', flag: 'RU' },
  { code: 'uk', native: 'Українська', flag: 'UA' },
  { code: 'de', native: 'Deutsch', flag: 'DE' },
  { code: 'fr', native: 'Français', flag: 'FR' },
  { code: 'es', native: 'Español', flag: 'ES' },
  { code: 'pt', native: 'Português', flag: 'BR' },
  { code: 'it', native: 'Italiano', flag: 'IT' },
  { code: 'az', native: 'Azərbaycanca', flag: 'AZ' },
  { code: 'sw', native: 'Kiswahili', flag: 'KE' },
  { code: 'ha', native: 'Hausa', flag: 'NG' },
  { code: 'yo', native: 'Yorùbá', flag: 'NG' },
] as const;
export type LangCode = (typeof LANGS)[number]['code'];

const LAZY = import.meta.glob('./locales/*.json', { import: 'default' }) as Record<string, () => Promise<Record<string, unknown>>>;

// Sagdan sola yazilan diller
export const RTL_LANGS = ['ar', 'fa', 'ur'];

const STORAGE_KEY = 'ludora.lang';
const supported = (c: string) => LANGS.some((l) => l.code === c);

function readSavedLang(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Cihaz dilini okur (IP veya konum KULLANILMAZ). Desteklenmiyorsa Ingilizce. */
function detectLang(): string {
  const saved = readSavedLang();
  if (saved && supported(saved)) return saved;
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of prefs) {
    const low = tag.toLowerCase();
    if (low.startsWith('tl') || low.startsWith('fil')) return 'fil';
    const base = low.split('-')[0];
    if (supported(base)) return base;
  }
  return 'en';
}

function applyDocumentLang(lng: string) {
  document.documentElement.lang = lng;
  document.documentElement.dir = RTL_LANGS.includes(lng) ? 'rtl' : 'ltr';
  // Oyunlarda sirasi gelen oyuncunun uzerindeki "SIRA" etiketi (CSS icinden okunur)
  const badge = i18n.t('online.turnBadge', { lng, defaultValue: '' });
  document.documentElement.style.setProperty('--turn-label', JSON.stringify(badge || '▶'));
  document.documentElement.style.setProperty('--your-turn', JSON.stringify(i18n.t('fx.yourTurn', { lng, defaultValue: '' }) || '🔔'));
}

async function ensureBundle(lng: string) {
  if (i18n.hasResourceBundle(lng, 'translation')) return;
  const load = LAZY[`./locales/${lng}.json`];
  if (!load) return;
  const data = await load();
  i18n.addResourceBundle(lng, 'translation', data, true, true);
}

/** Dili degistirir (gerekirse dosyasini indirir). */
export async function setLanguage(lng: string) {
  if (!supported(lng)) lng = 'en';
  await ensureBundle(lng);
  await i18n.changeLanguage(lng);
}

const initial = detectLang();
i18n.use(initReactI18next).init({
  resources: {},
  lng: initial,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

/** Ilk dil hazir: uygulama bundan sonra cizilir. Dosya indirilemezse Ingilizce denenir. */
export const i18nReady = ensureBundle(initial)
  .catch(() => ensureBundle('en').then(() => i18n.changeLanguage('en')))
  .catch(() => {})
  .then(() => applyDocumentLang(i18n.language));

i18n.on('languageChanged', (lng) => {
  applyDocumentLang(lng);
  try {
    localStorage.setItem(STORAGE_KEY, lng);
  } catch {
    /* gizli sekme vb. - yok say */
  }
});

export default i18n;
