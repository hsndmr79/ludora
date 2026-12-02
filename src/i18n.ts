import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import tr from './locales/tr.json';
import en from './locales/en.json';

// Yeni dil eklemek: src/locales altina <kod>.json ekle ve asagidaki listeye yaz.
export const resources = { tr: { translation: tr }, en: { translation: en } } as const;
export type LangCode = keyof typeof resources;

// Sagdan sola yazilan diller (eklendiklerinde otomatik RTL olur)
const RTL_LANGS = ['ar', 'fa', 'ur'];

const STORAGE_KEY = 'ludora.lang';

function readSavedLang(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Cihaz dilini okur (IP veya konum KULLANILMAZ). Desteklenmiyorsa Ingilizce. */
function detectLang(): LangCode {
  const saved = readSavedLang();
  if (saved && saved in resources) return saved as LangCode;
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of prefs) {
    const base = tag.toLowerCase().split('-')[0];
    if (base in resources) return base as LangCode;
  }
  return 'en';
}

function applyDocumentLang(lng: string) {
  document.documentElement.lang = lng;
  document.documentElement.dir = RTL_LANGS.includes(lng) ? 'rtl' : 'ltr';
}

i18n.use(initReactI18next).init({
  resources,
  lng: detectLang(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

applyDocumentLang(i18n.language);
i18n.on('languageChanged', (lng) => {
  applyDocumentLang(lng);
  try {
    localStorage.setItem(STORAGE_KEY, lng);
  } catch {
    /* gizli sekme vb. - yok say */
  }
});

export default i18n;
